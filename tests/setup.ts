import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";

// Every test file gets its own isolated SQLite data dir and encryption key so tests never touch
// the real .data/monitor.db and can't bleed state into each other across files.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "coinpulse-test-"));
process.env.MONITOR_DATA_DIR = dir;
process.env.SETTINGS_ENCRYPTION_KEY = "vitest-only-encryption-key";
process.env.ADMIN_EMAILS = "admin@example.com";

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});
