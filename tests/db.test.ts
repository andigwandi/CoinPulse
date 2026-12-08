import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Each test gets its own fresh on-disk DB (and a fresh import of lib/db, since DATA_DIR is computed
// once at module load) so migration behavior can be tested without state leaking between cases.
let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "coinpulse-db-test-"));
  process.env.MONITOR_DATA_DIR = dir;
  vi.resetModules();
  delete (globalThis as unknown as { __db?: unknown }).__db;
});

afterEach(() => {
  delete (globalThis as unknown as { __db?: unknown }).__db;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("db()", () => {
  it("creates the expected tables on first use", async () => {
    const { db } = await import("@/lib/db");
    const d = db();
    const tables = d.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
    const names = tables.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(["settings", "portfolio_snapshots", "market_snapshots", "insights", "request_log"]));
  });

  it("migrates a legacy pre-auth settings table (no user_id) by dropping and recreating it", async () => {
    const legacy = new DatabaseSync(path.join(dir, "monitor.db"));
    legacy.exec("CREATE TABLE settings (mode TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (mode, key));");
    legacy.exec("INSERT INTO settings (mode, key, value) VALUES ('live', 'watchlist', 'BTC/INR')");
    legacy.close();

    const { db } = await import("@/lib/db");
    const d = db();
    const cols = d.prepare("PRAGMA table_info(settings)").all() as { name: string }[];
    expect(cols.some((c) => c.name === "user_id")).toBe(true);
    // The legacy row (keyed by mode, not user_id) must not have survived the migration.
    const count = d.prepare("SELECT COUNT(*) AS n FROM settings").get() as { n: number };
    expect(count.n).toBe(0);
  });

  it("leaves an already-migrated settings table untouched", async () => {
    const pre = new DatabaseSync(path.join(dir, "monitor.db"));
    pre.exec("CREATE TABLE settings (user_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (user_id, key));");
    pre.exec("INSERT INTO settings (user_id, key, value) VALUES ('user_1', 'watchlist', 'BTC/INR')");
    pre.close();

    const { db } = await import("@/lib/db");
    const d = db();
    const count = d.prepare("SELECT COUNT(*) AS n FROM settings").get() as { n: number };
    expect(count.n).toBe(1);
  });
});
