import { db } from "@/lib/db";
import { handle, isDemo } from "@/lib/http";

export const dynamic = "force-dynamic";

// Cached portfolio value history (last 7 days) for the sparkline.
export const GET = handle(async (req, ctx) => {
  const mode = isDemo(req) ? "demo" : "live";
  const rows = db()
    .prepare("SELECT ts, total_inr AS totalInr, pnl24h_inr AS pnl24hInr FROM portfolio_snapshots WHERE user_id = ? AND mode = ? AND ts > ? ORDER BY ts ASC LIMIT 2000")
    .all(ctx.userId, mode, Date.now() - 7 * 86_400_000);
  return { points: rows };
});
