export type Side = "buy" | "sell";

export interface Ticker {
  symbol: string;
  last: number;
  open: number;
  high: number;
  low: number;
  bid: number | null;
  ask: number | null;
  change24hPct: number;
  baseVolume: number;
  quoteVolume: number;
}

export interface Trade {
  ts: number;
  side: Side; // taker side
  price: number;
  amount: number;
  cost: number;
}

export interface OrderBook {
  bids: [number, number][];
  asks: [number, number][];
}

/** [timestamp, open, high, low, close, volume] */
export type Candle = [number, number, number, number, number, number];

export interface RawMarket {
  ticker: Ticker;
  book: OrderBook;
  trades: Trade[];
  candles: Candle[];
}

export interface WindowFlow {
  buy: number;
  sell: number;
  buyPct: number; // taker buy share of quote volume, 0-100
  trades: number;
}

export interface Wall {
  side: Side; // buy = bid wall, sell = ask wall
  price: number;
  size: number;
  notional: number;
  multiple: number; // vs median level size
  distancePct: number; // from mid
}

export interface WhaleTrade extends Trade {
  symbol: string;
  multiple: number; // vs median trade cost
}

export interface CoinSnapshot {
  symbol: string;
  ticker: Ticker;
  flow: { "5m": WindowFlow; "15m": WindowFlow; "1h": WindowFlow; coverageMin: number };
  book: {
    imbalance: number; // -1 (ask heavy) .. +1 (bid heavy) within 1% of mid
    bidNotional: number;
    askNotional: number;
    spreadPct: number;
    walls: Wall[];
    depth: { price: number; bids: number | null; asks: number | null }[];
  };
  whales: WhaleTrade[];
  indicators: {
    rsi14: number | null;
    ema20: number | null;
    ema50: number | null;
    trend: "up" | "down" | "flat";
    rangeHigh: number;
    rangeLow: number;
  };
  spike: { ratio: number; direction: "buy" | "sell" | "flat"; netQuote5m: number };
  closes: { t: number; c: number; v: number }[];
}

export interface MarketResponse {
  mode: "live" | "demo";
  ts: number;
  coins: CoinSnapshot[];
  whaleAlerts: WhaleTrade[];
  warnings: string[];
}

export interface Holding {
  asset: string;
  free: number;
  locked: number;
  total: number;
  priceInr: number | null;
  valueInr: number | null;
  valueUsdt: number | null;
  avgBuyInr: number | null;
  unrealizedPnlInr: number | null;
  unrealizedPnlPct: number | null;
  pnl24hInr: number | null;
  change24hPct: number | null;
}

export interface PortfolioResponse {
  mode: "live" | "demo";
  ts: number;
  inrBalance: number;
  usdtInr: number | null;
  totalValueInr: number;
  totalValueUsdt: number | null;
  pnl24hInr: number;
  pnl24hPct: number;
  holdings: Holding[];
  warnings: string[];
}

export const sentimentValues = ["bullish", "bearish", "neutral"] as const;
