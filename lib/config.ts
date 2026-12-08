import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, db } from "./db";

export const OPENAI_MODELS = ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"] as const;
export const DEFAULT_WATCHLIST = ["BTC/INR", "ETH/INR", "SOL/INR", "XRP/INR", "BTC/USDT", "ETH/USDT"];

const SECRET_KEYS = ["zebpayKey", "zebpaySecret", "openaiKey"] as const;
type PlainKey = "openaiModel" | "watchlist";
export type SettingKey = (typeof SECRET_KEYS)[number] | PlainKey;

// Secrets are per-user only — no env fallback, otherwise every new sign-up would silently inherit
// the instance owner's ZebPay/OpenAI credentials. Only non-secret preferences may fall back to env
// so operators can still ship sane instance-wide defaults (e.g. a default watchlist).
const ENV_MAP: Partial<Record<SettingKey, string>> = {
  openaiModel: "OPENAI_MODEL",
  watchlist: "WATCHLIST",
};

function encryptionKey(): Buffer {
  if (process.env.SETTINGS_ENCRYPTION_KEY) {
    return crypto.createHash("sha256").update(process.env.SETTINGS_ENCRYPTION_KEY).digest();
  }
  const file = path.join(DATA_DIR, "secret.key");
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(file, "utf8").trim(), "hex");
}

function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(":");
}

function decrypt(blob: string): string | null {
  try {
    const [, iv, tag, enc] = blob.split(":");
    const d = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(enc, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

function isSecret(key: SettingKey): key is (typeof SECRET_KEYS)[number] {
  return (SECRET_KEYS as readonly string[]).includes(key);
}

function readOverride(userId: string, key: SettingKey): string | null {
  const row = db().prepare("SELECT value FROM settings WHERE user_id = ? AND key = ?").get(userId, key) as { value: string } | undefined;
  if (!row) return null;
  return isSecret(key) ? decrypt(row.value) : row.value;
}

export function getSetting(userId: string, key: SettingKey): string | null {
  const override = readOverride(userId, key);
  if (override) return override;
  if (isSecret(key)) return null;
  return process.env[ENV_MAP[key]!]?.trim() || null;
}

export function setSetting(userId: string, key: SettingKey, value: string | null) {
  if (!value) {
    db().prepare("DELETE FROM settings WHERE user_id = ? AND key = ?").run(userId, key);
    return;
  }
  const stored = isSecret(key) ? encrypt(value) : value;
  db()
    .prepare("INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value")
    .run(userId, key, stored);
}

export function getWatchlist(userId: string): string[] {
  const raw = getSetting(userId, "watchlist");
  const list = raw ? raw.split(",").map((s) => s.trim().toUpperCase()).filter((s) => /^[A-Z0-9]{2,10}\/[A-Z0-9]{2,10}$/.test(s)) : [];
  return list.length ? list.slice(0, 12) : DEFAULT_WATCHLIST;
}

export function getModel(userId: string): string {
  return getSetting(userId, "openaiModel") || "gpt-4o-mini";
}

export function zebpayCreds(userId: string) {
  const key = getSetting(userId, "zebpayKey");
  const secret = getSetting(userId, "zebpaySecret");
  return key && secret ? { key, secret } : null;
}

/** Whether this user has configured their own ZebPay / OpenAI credentials (used by the admin dashboard). */
export function hasCredential(userId: string, key: (typeof SECRET_KEYS)[number]): boolean {
  return readOverride(userId, key) !== null;
}

function mask(v: string | null) {
  return v ? `••••${v.slice(-4)}` : null;
}

export function settingsView(userId: string) {
  const src = (k: SettingKey) => (readOverride(userId, k) ? "ui" : !isSecret(k) && process.env[ENV_MAP[k]!] ? "env" : "none");
  return {
    zebpayKey: { masked: mask(getSetting(userId, "zebpayKey")), source: src("zebpayKey") },
    zebpaySecret: { masked: mask(getSetting(userId, "zebpaySecret")), source: src("zebpaySecret") },
    openaiKey: { masked: mask(getSetting(userId, "openaiKey")), source: src("openaiKey") },
    openaiModel: getModel(userId),
    watchlist: getWatchlist(userId),
    models: OPENAI_MODELS,
  };
}

/** Remove this user's configured secrets from text before it leaves the server. */
export function redact(userId: string, text: string): string {
  let out = text;
  for (const k of SECRET_KEYS) {
    const v = getSetting(userId, k);
    if (v && v.length > 4) out = out.split(v).join("[redacted]");
  }
  return out;
}
