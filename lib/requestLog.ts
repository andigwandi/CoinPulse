import { db } from "./db";

export interface RequestLogEntry {
  userId: string | null;
  method: string;
  path: string;
  status: number;
  durationMs: number;
}

/** Fire-and-forget API request logging for the admin dashboard; must never break the request it logs. */
export function logRequest(entry: RequestLogEntry) {
  try {
    db()
      .prepare("INSERT INTO request_log (ts, user_id, method, path, status, duration_ms) VALUES (?,?,?,?,?,?)")
      .run(Date.now(), entry.userId, entry.method, entry.path, entry.status, entry.durationMs);
    // Trim occasionally rather than on every write; keeps the log bounded without adding per-request cost.
    if (Math.random() < 0.01) db().prepare("DELETE FROM request_log WHERE ts < ?").run(Date.now() - 30 * 86_400_000);
  } catch {
    /* logging must never break a request */
  }
}
