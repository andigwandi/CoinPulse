import { db } from "./db";
import { MOCK_HOLDINGS, mockTickers } from "./mock";
import { client, liveAvgBuy, liveBalances, liveTickers } from "./zebpay";
import type { Holding, PortfolioResponse, Ticker } from "./types";

const g = globalThis as unknown as { __lastPortfolioSnap?: Map<string, number> };

async function priceTable(assets: string[], demo: boolean): Promise<Map<string, Ticker>> {
  const syms = [...assets.filter((a) => a !== "INR").map((a) => `${a}/INR`), "USDT/INR"];
  if (demo) return new Map(mockTickers(syms).map((t) => [t.symbol, t]));
  const { ex } = await client({ authed: false });
  const valid = syms.filter((s) => (ex.markets ?? {})[s]);
  if (!valid.length) return new Map();
  return new Map((await liveTickers(valid)).map((t) => [t.symbol, t]));
}

export async function getPortfolio(demo: boolean, userId: string): Promise<PortfolioResponse> {
  const balances = demo
    ? MOCK_HOLDINGS.map((h) => ({ asset: h.asset, free: h.free, locked: h.locked }))
    : await liveBalances(userId);
  const warnings: string[] = [];
  const prices = await priceTable(balances.map((b) => b.asset), demo);
  const usdtInr = prices.get("USDT/INR")?.last ?? null;

  const holdings: Holding[] = [];
  let inrBalance = 0;
  for (const b of balances) {
    const total = b.free + b.locked;
    if (b.asset === "INR") {
      inrBalance = total;
      continue;
    }
    const t = prices.get(`${b.asset}/INR`);
    const priceInr = b.asset === "USDT" && usdtInr ? usdtInr : (t?.last ?? null);
    if (priceInr === null) warnings.push(`No INR market for ${b.asset}; excluded from totals.`);
    const avgBuyInr = demo ? (MOCK_HOLDINGS.find((h) => h.asset === b.asset)?.avgBuyInr ?? null) : await liveAvgBuy(userId, b.asset);
    const valueInr = priceInr === null ? null : priceInr * total;
    const open = t?.open ?? null;
    holdings.push({
      asset: b.asset,
      free: b.free,
      locked: b.locked,
      total,
      priceInr,
      valueInr,
      valueUsdt: valueInr !== null && usdtInr ? valueInr / usdtInr : null,
      avgBuyInr,
      unrealizedPnlInr: avgBuyInr !== null && priceInr !== null ? (priceInr - avgBuyInr) * total : null,
      unrealizedPnlPct: avgBuyInr && priceInr !== null ? ((priceInr - avgBuyInr) / avgBuyInr) * 100 : null,
      pnl24hInr: t && open !== null ? (t.last - open) * total : null,
      change24hPct: t ? t.change24hPct : null,
    });
  }
  holdings.sort((a, b) => (b.valueInr ?? 0) - (a.valueInr ?? 0));

  const holdingsValue = holdings.reduce((a, h) => a + (h.valueInr ?? 0), 0);
  const totalValueInr = holdingsValue + inrBalance;
  const pnl24hInr = holdings.reduce((a, h) => a + (h.pnl24hInr ?? 0), 0);
  const prev = totalValueInr - pnl24hInr;

  const mode = demo ? "demo" : "live";
  const now = Date.now();
  const lastSnap = (g.__lastPortfolioSnap ??= new Map());
  if (now - (lastSnap.get(userId) ?? 0) > 60_000) {
    lastSnap.set(userId, now);
    try {
      db().prepare("INSERT INTO portfolio_snapshots (ts, user_id, mode, total_inr, pnl24h_inr) VALUES (?,?,?,?,?)").run(now, userId, mode, totalValueInr, pnl24hInr);
    } catch {
      /* ignore */
    }
  }

  return {
    mode,
    ts: now,
    inrBalance,
    usdtInr,
    totalValueInr,
    totalValueUsdt: usdtInr ? totalValueInr / usdtInr : null,
    pnl24hInr,
    pnl24hPct: prev > 0 ? (pnl24hInr / prev) * 100 : 0,
    holdings,
    warnings,
  };
}
