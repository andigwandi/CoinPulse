import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { DEFAULT_WATCHLIST, getModel, getSetting, getWatchlist, hasCredential, redact, setSetting, settingsView, zebpayCreds } from "@/lib/config";

function uid() {
  return `user_${crypto.randomUUID()}`;
}

describe("settings: secrets", () => {
  it("round-trips a secret through encrypt/decrypt", () => {
    const u = uid();
    setSetting(u, "zebpayKey", "zp-key-abc123");
    expect(getSetting(u, "zebpayKey")).toBe("zp-key-abc123");
  });

  it("never stores a secret in plaintext", () => {
    const u = uid();
    setSetting(u, "zebpaySecret", "super-secret-value");
    const row = db().prepare("SELECT value FROM settings WHERE user_id = ? AND key = ?").get(u, "zebpaySecret") as { value: string };
    expect(row.value).not.toContain("super-secret-value");
    expect(row.value.startsWith("v1:")).toBe(true);
  });

  it("deletes the row when set to a falsy value", () => {
    const u = uid();
    setSetting(u, "openaiKey", "sk-test");
    expect(getSetting(u, "openaiKey")).toBe("sk-test");
    setSetting(u, "openaiKey", null);
    expect(getSetting(u, "openaiKey")).toBeNull();
  });

  it("never falls back to an env var for secrets", () => {
    const u = uid();
    process.env.OPENAI_API_KEY = "instance-owner-key";
    try {
      expect(getSetting(u, "openaiKey")).toBeNull();
    } finally {
      delete process.env.OPENAI_API_KEY;
    }
  });

  it("isolates secrets between users", () => {
    const alice = uid();
    const bob = uid();
    setSetting(alice, "zebpayKey", "alice-key");
    expect(getSetting(bob, "zebpayKey")).toBeNull();
    expect(getSetting(alice, "zebpayKey")).toBe("alice-key");
  });

  it("zebpayCreds requires both key and secret", () => {
    const u = uid();
    expect(zebpayCreds(u)).toBeNull();
    setSetting(u, "zebpayKey", "k");
    expect(zebpayCreds(u)).toBeNull();
    setSetting(u, "zebpaySecret", "s");
    expect(zebpayCreds(u)).toEqual({ key: "k", secret: "s" });
  });

  it("hasCredential reflects whether a user configured a key, ignoring env", () => {
    const u = uid();
    expect(hasCredential(u, "openaiKey")).toBe(false);
    setSetting(u, "openaiKey", "sk-test");
    expect(hasCredential(u, "openaiKey")).toBe(true);
  });
});

describe("settings: non-secret preferences", () => {
  it("falls back to the default watchlist when unset", () => {
    const u = uid();
    expect(getWatchlist(u)).toEqual(DEFAULT_WATCHLIST);
  });

  it("parses and validates a custom watchlist, dropping malformed pairs", () => {
    const u = uid();
    setSetting(u, "watchlist", "btc/inr, not-a-pair, eth/usdt");
    expect(getWatchlist(u)).toEqual(["BTC/INR", "ETH/USDT"]);
  });

  it("defaults the model to gpt-4o-mini", () => {
    const u = uid();
    expect(getModel(u)).toBe("gpt-4o-mini");
  });
});

describe("settingsView", () => {
  it("masks secrets to only the last 4 characters", () => {
    const u = uid();
    setSetting(u, "zebpayKey", "zp-key-abc123");
    expect(settingsView(u).zebpayKey.masked).toBe("••••c123");
  });

  it("reports source 'ui' once a secret is set and 'none' otherwise", () => {
    const u = uid();
    expect(settingsView(u).openaiKey.source).toBe("none");
    setSetting(u, "openaiKey", "sk-test");
    expect(settingsView(u).openaiKey.source).toBe("ui");
  });
});

describe("redact", () => {
  it("replaces a configured secret with [redacted] wherever it appears in text", () => {
    const u = uid();
    setSetting(u, "openaiKey", "sk-super-secret-token");
    const text = `Request failed, key sk-super-secret-token was rejected`;
    expect(redact(u, text)).toBe("Request failed, key [redacted] was rejected");
  });

  it("leaves text unchanged when the user has no secrets configured", () => {
    const u = uid();
    const text = "nothing to see here";
    expect(redact(u, text)).toBe(text);
  });
});
