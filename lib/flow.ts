import { ema, median, percentile, rsi } from "./indicators";
import type { CoinSnapshot, RawMarket, Trade, Wall, WhaleTrade, WindowFlow } from "./types";

const MIN = 60_000;

function windowFlow(trades: Trade[], now: number, ms: number): WindowFlow {
  let buy = 0;
  let sell = 0;
  let n = 0;
  for (const t of trades) {
    if (now - t.ts > ms) continue;
    n++;
    if (t.side === "buy") buy += t.cost;
    else sell += t.cost;
  }
  const total = buy + sell;
  return { buy, sell, buyPct: total ? (buy / total) * 100 : 50, trades: n };
}

function findWhales(symbol: string, trades: Trade[], now: number): WhaleTrade[] {
  const recent = trades.filter((t) => now - t.ts <= 60 * MIN);
  if (recent.length < 10) return [];
  const costs = recent.map((t) => t.cost);
  const med = median(costs) || 1;
  const threshold = Math.max(percentile(costs, 0.97), med * 6);
  return recent
    .filter((t) => t.cost >= threshold)
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 5)
    .map((t) => ({ ...t, symbol, multiple: t.cost / med }));
}

function analyseBook(raw: RawMarket) {
  const { bids, asks } = raw.book;
  const bestBid = bids[0]?.[0] ?? raw.ticker.last;
  const bestAsk = asks[0]?.[0] ?? raw.ticker.last;
  const mid = (bestBid + bestAsk) / 2;
  const within = (p: number) => Math.abs(p - mid) / mid <= 0.01;

  const bidNotional = bids.filter(([p]) => within(p)).reduce((a, [p, q]) => a + p * q, 0);
  const askNotional = asks.filter(([p]) => within(p)).reduce((a, [p, q]) => a + p * q, 0);
  const sum = bidNotional + askNotional;

  const walls: Wall[] = [];
  const collect = (levels: [number, number][], side: "buy" | "sell") => {
    const top = levels.slice(0, 40);
    const med = median(top.map(([, q]) => q)) || 1;
    top
      .map(([price, size]) => ({ price, size, multiple: size / med }))
      .filter((l) => l.multiple >= 4 && top.length >= 8)
      .sort((a, b) => b.multiple - a.multiple)
      .slice(0, 2)
      .forEach((l) =>
        walls.push({
          side,
          price: l.price,
          size: l.size,
          notional: l.price * l.size,
          multiple: l.multiple,
          distancePct: ((l.price - mid) / mid) * 100,
        }),
      );
  };
  collect(bids, "buy");
  collect(asks, "sell");

  // cumulative depth for chart
  const depth: CoinSnapshot["book"]["depth"] = [];
  let cum = 0;
  const bidPts = bids.slice(0, 30).map(([price, q]) => ({ price, bids: (cum += q), asks: null as number | null }));
  cum = 0;
  const askPts = asks.slice(0, 30).map(([price, q]) => ({ price, bids: null as number | null, asks: (cum += q) }));
  depth.push(...bidPts.reverse(), ...askPts);

  return {
    imbalance: sum ? (bidNotional - askNotional) / sum : 0,
    bidNotional,
    askNotional,
    spreadPct: mid ? ((bestAsk - bestBid) / mid) * 100 : 0,
    walls,
    depth,
  };
}

export function buildSnapshot(raw: RawMarket, now = Date.now()): CoinSnapshot {
  const { ticker, trades, candles } = raw;
  const symbol = ticker.symbol;
  const closesArr = candles.map((c) => c[4]);
  const e20 = ema(closesArr, 20);
  const e50 = ema(closesArr, 50);
  const last = ticker.last;
  const trend = e20 && e50 ? (e20 > e50 * 1.002 ? "up" : e20 < e50 * 0.998 ? "down" : "flat") : "flat";

  const f5 = windowFlow(trades, now, 5 * MIN);
  const f15 = windowFlow(trades, now, 15 * MIN);
  const f60 = windowFlow(trades, now, 60 * MIN);
  const oldest = trades.length ? Math.min(...trades.map((t) => t.ts)) : now;
  const spanMs = Math.min(60 * MIN, Math.max(0, now - oldest));

  // 5m volume vs the average 5m volume across the covered span
  let ratio = 1;
  if (spanMs >= 15 * MIN) {
    const baseline = ((f60.buy + f60.sell) / spanMs) * 5 * MIN;
    ratio = baseline > 0 ? (f5.buy + f5.sell) / baseline : 1;
  }
  const net = f5.buy - f5.sell;
  const direction = f5.buy + f5.sell === 0 ? "flat" : f5.buyPct >= 55 ? "buy" : f5.buyPct <= 45 ? "sell" : "flat";

  return {
    symbol,
    ticker,
    flow: { "5m": f5, "15m": f15, "1h": f60, coverageMin: Math.round(spanMs / MIN) },
    book: analyseBook(raw),
    whales: findWhales(symbol, trades, now),
    indicators: {
      rsi14: rsi(closesArr, 14),
      ema20: e20,
      ema50: e50,
      trend,
      rangeHigh: candles.length ? Math.max(...candles.map((c) => c[2])) : last,
      rangeLow: candles.length ? Math.min(...candles.map((c) => c[3])) : last,
    },
    spike: { ratio, direction, netQuote5m: net },
    closes: candles.map((c) => ({ t: c[0], c: c[4], v: c[5] })),
  };
}
