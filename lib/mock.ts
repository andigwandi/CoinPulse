import type { Candle, OrderBook, RawMarket, Side, Ticker, Trade } from "./types";

// Deterministic demo data: values are pure functions of (symbol, time), so polling shows a coherent, slowly evolving market.

const BASE: Record<string, number> = {
  "BTC/INR": 5_650_000,
  "ETH/INR": 215_000,
  "SOL/INR": 12_800,
  "XRP/INR": 190,
  "DOGE/INR": 13.5,
  "ADA/INR": 52,
  "USDT/INR": 88,
  "BTC/USDT": 67_000,
  "ETH/USDT": 2_550,
  "SOL/USDT": 152,
  "XRP/USDT": 2.25,
};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const baseOf = (symbol: string) => BASE[symbol] ?? 100 + (hash(symbol) % 900);

export function mockPrice(symbol: string, t: number): number {
  const h = hash(symbol);
  const ph = (h % 628) / 100;
  const x = t / 3_600_000;
  const drift = 0.035 * Math.sin(x / 5 + ph) + 0.012 * Math.sin(x * 1.7 + ph * 2) + 0.004 * Math.sin(x * 9 + ph * 3);
  return baseOf(symbol) * (1 + drift);
}

function buyBias(symbol: string, t: number) {
  const ph = (hash(symbol) % 628) / 100;
  return 0.5 + 0.2 * Math.sin(t / 900_000 + ph) + 0.06 * Math.sin(t / 130_000 + ph * 3);
}

function mockTrades(symbol: string, now: number): Trade[] {
  const out: Trade[] = [];
  const slot = 10_000;
  const startSlot = Math.floor((now - 3_600_000) / slot);
  const endSlot = Math.floor(now / slot);
  const base = baseOf(symbol);
  const unit = 40_000 / (symbol.endsWith("/USDT") ? 85 : 1); // typical trade notional in quote
  for (let s = startSlot; s <= endSlot; s++) {
    const r = rng(hash(symbol) ^ Math.imul(s, 2654435761));
    const n = Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const ts = s * slot + Math.floor(r() * slot);
      if (ts > now) continue;
      const price = mockPrice(symbol, ts) * (1 + (r() - 0.5) * 0.0006);
      let cost = unit * (0.15 + r() * r() * 4);
      if (r() < 0.012) cost *= 12 + r() * 25; // whale prints
      const side: Side = r() < buyBias(symbol, ts) ? "buy" : "sell";
      out.push({ ts, side, price, amount: cost / price, cost });
    }
  }
  // a volume burst in the last few minutes for some symbols
  const burst = hash(symbol + Math.floor(now / 1_800_000)) % 3 === 0;
  if (burst) {
    const r = rng(hash(symbol) ^ Math.floor(now / 20_000));
    for (let i = 0; i < 14; i++) {
      const ts = now - Math.floor(r() * 4 * 60_000);
      const price = mockPrice(symbol, ts);
      const cost = unit * (1 + r() * 3);
      const side: Side = hash(symbol + "d" + Math.floor(now / 1_800_000)) % 2 ? "buy" : "sell";
      out.push({ ts, side: r() < 0.85 ? side : side === "buy" ? "sell" : "buy", price, amount: cost / price, cost });
    }
  }
  void base;
  return out.sort((a, b) => b.ts - a.ts);
}

function mockBook(symbol: string, now: number): OrderBook {
  const mid = mockPrice(symbol, now);
  const bucket = Math.floor(now / 5000);
  const r = rng(hash(symbol) ^ bucket);
  const tick = mid * 0.0002;
  const qty = (40_000 / (symbol.endsWith("/USDT") ? 85 : 1)) / mid;
  const skew = (buyBias(symbol, now) - 0.5) * 2; // more bids when buyers dominate
  const wallBid = 4 + Math.floor(r() * 12);
  const wallAsk = 4 + Math.floor(r() * 12);
  const bids: [number, number][] = [];
  const asks: [number, number][] = [];
  for (let i = 0; i < 50; i++) {
    const bq = qty * (0.5 + r()) * (1 + skew * 0.5) * (i === wallBid && r() < 0.8 ? 9 : 1);
    const aq = qty * (0.5 + r()) * (1 - skew * 0.5) * (i === wallAsk && r() < 0.8 ? 9 : 1);
    bids.push([mid - tick * (i + 1), bq]);
    asks.push([mid + tick * (i + 1), aq]);
  }
  return { bids, asks };
}

function mockCandles(symbol: string, now: number): Candle[] {
  const step = 900_000;
  const end = Math.floor(now / step) * step;
  const out: Candle[] = [];
  for (let i = 99; i >= 0; i--) {
    const t = end - i * step;
    const o = mockPrice(symbol, t);
    const c = mockPrice(symbol, t + step);
    const r = rng(hash(symbol) ^ (t / step));
    const wick = o * 0.0015;
    out.push([t, o, Math.max(o, c) + r() * wick, Math.min(o, c) - r() * wick, c, (0.5 + r()) * 100]);
  }
  return out;
}

export function mockTickers(symbols: string[], now = Date.now()): Ticker[] {
  return symbols.map((symbol) => {
    const last = mockPrice(symbol, now);
    const open = mockPrice(symbol, now - 86_400_000);
    let high = last;
    let low = last;
    for (let i = 0; i < 96; i++) {
      const p = mockPrice(symbol, now - i * 900_000);
      high = Math.max(high, p);
      low = Math.min(low, p);
    }
    const quoteVolume = 40_000 * 9_000 * (0.6 + (hash(symbol) % 100) / 100) / (symbol.endsWith("/USDT") ? 85 : 1);
    return {
      symbol,
      last,
      open,
      high,
      low,
      bid: last * 0.9998,
      ask: last * 1.0002,
      change24hPct: ((last - open) / open) * 100,
      baseVolume: quoteVolume / last,
      quoteVolume,
    };
  });
}

export function mockRaw(symbols: string[], now = Date.now()): RawMarket[] {
  const tickers = mockTickers(symbols, now);
  return symbols.map((symbol, i) => ({
    ticker: tickers[i],
    book: mockBook(symbol, now),
    trades: mockTrades(symbol, now),
    candles: mockCandles(symbol, now),
  }));
}

export const MOCK_HOLDINGS = [
  { asset: "INR", free: 48_250.75, locked: 0, avgBuyInr: null },
  { asset: "BTC", free: 0.0215, locked: 0, avgBuyInr: 5_120_000 },
  { asset: "ETH", free: 0.84, locked: 0.1, avgBuyInr: 228_500 },
  { asset: "SOL", free: 9.5, locked: 0, avgBuyInr: 11_200 },
  { asset: "XRP", free: 410, locked: 0, avgBuyInr: 205 },
  { asset: "USDT", free: 120, locked: 0, avgBuyInr: null },
];
