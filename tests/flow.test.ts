import { describe, expect, it } from "vitest";
import { buildSnapshot } from "@/lib/flow";
import type { Candle, OrderBook, RawMarket, Trade } from "@/lib/types";

const NOW = 1_700_000_000_000;
const MIN = 60_000;

function candles(prices: number[]): Candle[] {
  return prices.map((c, i) => [NOW - (prices.length - i) * 15 * MIN, c, c + 1, c - 1, c, 100] as Candle);
}

function book(): OrderBook {
  return {
    bids: [
      [99, 10],
      [98, 10],
      [97, 10],
      [96, 10],
      [95, 10],
      [94, 10],
      [93, 10],
      [92, 100], // bid wall: 10x the median level size
    ],
    asks: [
      [101, 10],
      [102, 10],
      [103, 10],
      [104, 10],
      [105, 10],
      [106, 10],
      [107, 10],
      [108, 10],
    ],
  };
}

function baseRaw(overrides: Partial<RawMarket> = {}): RawMarket {
  return {
    ticker: {
      symbol: "BTC/INR",
      last: 100,
      open: 95,
      high: 102,
      low: 94,
      bid: 99,
      ask: 101,
      change24hPct: 5.26,
      baseVolume: 1000,
      quoteVolume: 100_000,
    },
    book: book(),
    trades: [],
    candles: candles(Array.from({ length: 60 }, (_, i) => 80 + i)),
    ...overrides,
  };
}

describe("buildSnapshot", () => {
  it("classifies a buy-heavy 5m window as 'buy' direction", () => {
    const trades: Trade[] = [
      { ts: NOW - 1 * MIN, side: "buy", price: 100, amount: 10, cost: 1000 },
      { ts: NOW - 2 * MIN, side: "buy", price: 100, amount: 10, cost: 1000 },
      { ts: NOW - 3 * MIN, side: "sell", price: 100, amount: 2, cost: 200 },
    ];
    const snap = buildSnapshot(baseRaw({ trades }), NOW);
    expect(snap.flow["5m"].buyPct).toBeGreaterThan(55);
    expect(snap.spike.direction).toBe("buy");
    expect(snap.spike.netQuote5m).toBe(1800);
  });

  it("reports 'flat' direction when there is no recent trade flow", () => {
    const snap = buildSnapshot(baseRaw({ trades: [] }), NOW);
    expect(snap.flow["5m"].buyPct).toBe(50);
    expect(snap.spike.direction).toBe("flat");
  });

  it("flags a whale trade that is far above the hourly median cost", () => {
    const trades: Trade[] = Array.from({ length: 15 }, (_, i) => ({
      ts: NOW - (i + 1) * MIN,
      side: "buy" as const,
      price: 100,
      amount: 1,
      cost: 100,
    }));
    trades.push({ ts: NOW - 1 * MIN, side: "buy", price: 100, amount: 100, cost: 50_000 });

    const snap = buildSnapshot(baseRaw({ trades }), NOW);
    expect(snap.whales.length).toBeGreaterThan(0);
    expect(snap.whales[0].cost).toBe(50_000);
  });

  it("does not flag whales when there are too few trades to establish a baseline", () => {
    const trades: Trade[] = [{ ts: NOW - 1 * MIN, side: "buy", price: 100, amount: 100, cost: 50_000 }];
    const snap = buildSnapshot(baseRaw({ trades }), NOW);
    expect(snap.whales).toHaveLength(0);
  });

  it("detects an order-book wall on the bid side", () => {
    const snap = buildSnapshot(baseRaw({ trades: [] }), NOW);
    expect(snap.book.walls.some((w) => w.side === "buy")).toBe(true);
  });

  it("computes an uptrend when ema20 is meaningfully above ema50", () => {
    const snap = buildSnapshot(baseRaw({ trades: [] }), NOW);
    expect(snap.indicators.trend).toBe("up");
  });

  it("carries the ticker symbol through to the snapshot", () => {
    const snap = buildSnapshot(baseRaw({ trades: [] }), NOW);
    expect(snap.symbol).toBe("BTC/INR");
  });
});
