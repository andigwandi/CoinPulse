import { getWatchlist } from "./config";
import { db } from "./db";
import { buildSnapshot } from "./flow";
import { mockRaw } from "./mock";
import { liveBook, liveCandles, liveTickers, liveTrades } from "./zebpay";
import type { CoinSnapshot, MarketResponse, RawMarket } from "./types";

const g = globalThis as unknown as { __lastSnap?: Record<string, number> };

function persist(userId: string, mode: string, coins: CoinSnapshot[]) {
  const last = (g.__lastSnap ??= {});
  const now = Date.now();
  const key = `m:${userId}:${mode}`;
  if (now - (last[key] ?? 0) < 60_000) return;
  last[key] = now;
  try {
    const stmt = db().prepare("INSERT INTO market_snapshots (ts, user_id, mode, symbol, last, buy_pct_5m, imbalance) VALUES (?,?,?,?,?,?,?)");
    for (const c of coins) stmt.run(now, userId, mode, c.symbol, c.ticker.last, c.flow["5m"].buyPct, c.book.imbalance);
    db().prepare("DELETE FROM market_snapshots WHERE ts < ?").run(now - 14 * 86_400_000);
  } catch {
    /* caching must never break the feed */
  }
}

export async function getRawMarkets(demo: boolean, userId: string, symbols = getWatchlist(userId)): Promise<{ raws: RawMarket[]; warnings: string[] }> {
  if (demo) return { raws: mockRaw(symbols), warnings: [] };
  const tickers = await liveTickers(symbols);
  const warnings: string[] = [];
  const settled = await Promise.all(
    tickers.map(async (ticker) => {
      const [book, trades, candles] = await Promise.allSettled([liveBook(ticker.symbol), liveTrades(ticker.symbol), liveCandles(ticker.symbol)]);
      const failed = [book, trades, candles].find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
      if (failed) warnings.push(`${ticker.symbol}: ${(failed.reason as Error).message}`);
      return {
        ticker,
        book: book.status === "fulfilled" ? book.value : { bids: [], asks: [] },
        trades: trades.status === "fulfilled" ? trades.value : [],
        candles: candles.status === "fulfilled" ? candles.value : [],
      } satisfies RawMarket;
    }),
  );
  const missing = symbols.filter((s) => !tickers.some((t) => t.symbol === s));
  if (missing.length) warnings.push(`Not listed on ZebPay: ${missing.join(", ")}`);
  return { raws: settled, warnings: [...new Set(warnings)].slice(0, 5) };
}

export async function getMarket(demo: boolean, userId: string): Promise<MarketResponse> {
  const { raws, warnings } = await getRawMarkets(demo, userId);
  const coins = raws.map((r) => buildSnapshot(r));
  persist(userId, demo ? "demo" : "live", coins);
  const whaleAlerts = coins
    .flatMap((c) => c.whales)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 15);
  return { mode: demo ? "demo" : "live", ts: Date.now(), coins, whaleAlerts, warnings };
}
