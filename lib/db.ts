import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

// Overridable so tests can point at an isolated temp directory instead of the real .data/monitor.db.
export const DATA_DIR = process.env.MONITOR_DATA_DIR || path.join(process.cwd(), ".data");

const g = globalThis as unknown as { __db?: DatabaseSync };

function hasColumn(d: DatabaseSync, table: string, col: string): boolean {
  const rows = d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return rows.some((r) => r.name === col);
}

function tableExists(d: DatabaseSync, table: string): boolean {
  return d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !== undefined;
}

/**
 * The app predates multi-user auth; these tables were previously keyed only by `mode` (demo/live).
 * Drop any pre-auth copies so the per-user schema below can be created cleanly. Only ever runs once
 * per table (no-op afterwards) and only ever touched cached/derived data, never user-entered secrets.
 */
function migrateToPerUserSchema(d: DatabaseSync) {
  for (const table of ["settings", "portfolio_snapshots", "market_snapshots", "insights"]) {
    if (tableExists(d, table) && !hasColumn(d, table, "user_id")) d.exec(`DROP TABLE ${table};`);
  }
}

export function db(): DatabaseSync {
  if (!g.__db) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const d = new DatabaseSync(path.join(DATA_DIR, "monitor.db"));
    migrateToPerUserSchema(d);
    d.exec(`
      CREATE TABLE IF NOT EXISTS settings (user_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (user_id, key));
      CREATE TABLE IF NOT EXISTS portfolio_snapshots (
        ts INTEGER NOT NULL, user_id TEXT NOT NULL, mode TEXT NOT NULL, total_inr REAL NOT NULL, pnl24h_inr REAL NOT NULL
      );
      CREATE TABLE IF NOT EXISTS market_snapshots (
        ts INTEGER NOT NULL, user_id TEXT NOT NULL, mode TEXT NOT NULL, symbol TEXT NOT NULL, last REAL NOT NULL,
        buy_pct_5m REAL NOT NULL, imbalance REAL NOT NULL
      );
      CREATE TABLE IF NOT EXISTS insights (ts INTEGER NOT NULL, user_id TEXT NOT NULL, mode TEXT NOT NULL, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS request_log (
        ts INTEGER NOT NULL, user_id TEXT, method TEXT NOT NULL, path TEXT NOT NULL, status INTEGER NOT NULL, duration_ms INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ps ON portfolio_snapshots(user_id, mode, ts);
      CREATE INDEX IF NOT EXISTS idx_ms ON market_snapshots(user_id, mode, symbol, ts);
      CREATE INDEX IF NOT EXISTS idx_in ON insights(user_id, mode, ts);
      CREATE INDEX IF NOT EXISTS idx_rl_ts ON request_log(ts);
      CREATE INDEX IF NOT EXISTS idx_rl_user ON request_log(user_id, ts);
    `);
    g.__db = d;
  }
  return g.__db;
}
