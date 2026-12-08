import ccxt, { type Exchange, type Ticker as CcxtTicker } from "ccxt";
import crypto from "node:crypto";
import { zebpayCreds } from "./config";
import { HttpError } from "./http";
import type { Candle, OrderBook, Ticker, Trade } from "./types";

interface ClientEntry {
  ex: Exchange;
  loaded?: Promise<void>;
}

const g = globalThis as unknown as {
  __zebPublic?: ClientEntry;
  // Each signed-in user may configure their own ZebPay credentials, so authed clients are cached
  // per credential (keyed by a hash of key+secret, not by userId, so shared re-use still works if
  // two users happen to use the same key — e.g. a shared read-only key).
  __zebAuthed?: Map<string, ClientEntry>;
  __zebCache?: Map<string, { exp: number; p: Promise<unknown> }>;
  __zebQueue?: { active: number; waiters: (() => void)[] };
};

const MAX_CONCURRENCY = 3;
const MAX_RETRIES = 3;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function acquire() {
  const q = (g.__zebQueue ??= { active: 0, waiters: [] });
  if (q.active >= MAX_CONCURRENCY) await new Promise<void>((r) => q.waiters.push(r));
  q.active++;
}
function release() {
  const q = g.__zebQueue!;
  q.active--;
  q.waiters.shift()?.();
}

function retryable(e: unknown): boolean {
  if (e instanceof ccxt.AuthenticationError || e instanceof ccxt.BadSymbol || e instanceof ccxt.PermissionDenied) return false;
  const msg = e instanceof Error ? e.message : "";
  // A Cloudflare/geo 403 will not heal by retrying
  if (/\b(401|403)\b/.test(msg)) return false;
  return (
    e instanceof ccxt.RateLimitExceeded ||
    e instanceof ccxt.DDoSProtection ||
    e instanceof ccxt.RequestTimeout ||
    e instanceof ccxt.ExchangeNotAvailable ||
    e instanceof ccxt.NetworkError
  );
}

/** Concurrency-limited call with exponential backoff + jitter on rate limits and transient errors. */
export async function withBackoff<T>(fn: () => Promise<T>): Promise<T> {
  let attempt = 0;
  for (;;) {
    await acquire();
    try {
      return await fn();
    } catch (e) {
      if (!retryable(e) || attempt >= MAX_RETRIES) throw friendly(e);
      const base = e instanceof ccxt.RateLimitExceeded ? 1500 : 500;
      await sleep(Math.min(10_000, base * 2 ** attempt) + Math.random() * 300);
      attempt++;
    } finally {
      release();
    }
  }
}

function friendly(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e);
  if (e instanceof ccxt.AuthenticationError || /\b401\b/.test(msg)) return new HttpError(401, "ZebPay rejected the API credentials (check key/secret, read permission and IP whitelist).", "AUTH");
  if (e instanceof ccxt.RateLimitExceeded) return new HttpError(429, "ZebPay rate limit hit; backing off.", "RATE_LIMIT");
  if (/\b403\b/.test(msg)) return new HttpError(502, "ZebPay returned 403 (blocked by Cloudflare / IP not whitelisted / region restriction).", "BLOCKED");
  return new HttpError(502, `ZebPay request failed: ${msg.replace(/<[^>]*>/g, " ").slice(0, 160)}`, "UPSTREAM");
}

/** Short-TTL cache with in-flight de-duplication; failures are cached briefly to avoid hammering. */
export function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const map = (g.__zebCache ??= new Map());
  const hit = map.get(key);
  if (hit && hit.exp > Date.now()) return hit.p as Promise<T>;
  const p = fn();
  const entry = { exp: Date.now() + ttlMs, p };
  map.set(key, entry);
  p.catch(() => {
    entry.exp = Math.min(entry.exp, Date.now() + 3000);
  });
  if (map.size > 500) for (const [k, v] of map) if (v.exp < Date.now()) map.delete(k);
  return p;
}

type ClientOpts = { authed: false } | { authed: true; userId: string };

/** Returns the ccxt exchange client plus a stable id for building per-credential cache keys. */
export async function client(opts: ClientOpts): Promise<{ ex: Exchange; id: string }> {
  const creds = opts.authed ? zebpayCreds(opts.userId) : null;
  if (opts.authed && !creds) throw new HttpError(400, "ZebPay API credentials are not configured. Add them in Settings.", "NOT_CONFIGURED");

  let entry: ClientEntry;
  let id: string;
  if (!creds) {
    id = "public";
    entry = g.__zebPublic ??= { ex: new ccxt.zebpay({ enableRateLimit: true, timeout: 15_000 }) };
  } else {
    id = crypto.createHash("sha256").update(creds.key + creds.secret).digest("hex").slice(0, 16);
    const map = (g.__zebAuthed ??= new Map());
    entry = map.get(id) ?? { ex: new ccxt.zebpay({ apiKey: creds.key, secret: creds.secret, enableRateLimit: true, timeout: 15_000 }) };
    map.set(id, entry);
    // Keep the map from growing unbounded if users rotate keys often.
    if (map.size > 200) {
      const oldest = map.keys().next().value;
      if (oldest && oldest !== id) map.delete(oldest);
    }
  }
  entry.ex.has["fetchCurrencies"] = false; // skip an extra request on every cold start
  entry.loaded ??= withBackoff(() => entry.ex.loadMarkets()).then(
    () => undefined,
    (e) => {
      entry.loaded = undefined;
      throw e;
    },
  );
  await entry.loaded;
  return { ex: entry.ex, id };
}

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);

function toTicker(t: CcxtTicker): Ticker {
  const last = num(t.last ?? t.close);
  const open = num(t.open, last);
  return {
    symbol: t.symbol ?? "",
    last,
    open,
    high: num(t.high, last),
    low: num(t.low, last),
    bid: t.bid ?? null,
    ask: t.ask ?? null,
    change24hPct: t.percentage != null ? num(t.percentage) : open ? ((last - open) / open) * 100 : 0,
    baseVolume: num(t.baseVolume),
    quoteVolume: num(t.quoteVolume, num(t.baseVolume) * last),
  };
}

// Market data (tickers/book/trades/candles) is exchange-wide, not user-specific, so it stays on a
// single shared public client + cache regardless of which signed-in user requests it.

export async function liveTickers(symbols: string[]): Promise<Ticker[]> {
  const { ex } = await client({ authed: false });
  const valid = symbols.filter((s) => (ex.markets ?? {})[s]);
  if (!valid.length) throw new HttpError(400, "None of the watchlist symbols exist on ZebPay.", "BAD_SYMBOL");
  const key = `tickers:${valid.join(",")}`;
  const all = await cached(key, 4000, () => withBackoff(() => ex.fetchTickers(valid)));
  return valid.filter((s) => all[s]).map((s) => toTicker(all[s]));
}

export async function liveBook(symbol: string): Promise<OrderBook> {
  const { ex } = await client({ authed: false });
  const ob = await cached(`book:${symbol}`, 4000, () => withBackoff(() => ex.fetchOrderBook(symbol, 50)));
  return { bids: ob.bids.map(([p, q]) => [Number(p), Number(q)]), asks: ob.asks.map(([p, q]) => [Number(p), Number(q)]) };
}

export async function liveTrades(symbol: string): Promise<Trade[]> {
  const { ex } = await client({ authed: false });
  const tr = await cached(`trades:${symbol}`, 5000, () => withBackoff(() => ex.fetchTrades(symbol, undefined, 500)));
  return tr
    .filter((t) => t.timestamp && t.price && t.amount && (t.side === "buy" || t.side === "sell"))
    .map((t) => ({ ts: t.timestamp!, side: t.side as "buy" | "sell", price: t.price!, amount: t.amount!, cost: t.cost ?? t.price! * t.amount! }));
}

export async function liveCandles(symbol: string): Promise<Candle[]> {
  const { ex } = await client({ authed: false });
  const c = await cached(`ohlcv:${symbol}`, 60_000, () => withBackoff(() => ex.fetchOHLCV(symbol, "15m", undefined, 100)));
  return c.map((r) => [num(r[0]), num(r[1]), num(r[2]), num(r[3]), num(r[4]), num(r[5])] as Candle);
}

export async function liveBalances(userId: string) {
  const { ex, id } = await client({ authed: true, userId });
  const b = await cached(`balance:${id}`, 5000, () => withBackoff(() => ex.fetchBalance()));
  const out: { asset: string; free: number; locked: number }[] = [];
  const free = (b.free ?? {}) as unknown as Record<string, number>;
  const used = (b.used ?? {}) as unknown as Record<string, number>;
  for (const [asset, total] of Object.entries((b.total ?? {}) as unknown as Record<string, number>)) {
    if (num(total) > 0) out.push({ asset, free: num(free[asset]), locked: num(used[asset]) });
  }
  return out;
}

/** Running-average cost basis from trade history (buys raise it, sells leave it unchanged). */
export async function liveAvgBuy(userId: string, asset: string, quote = "INR"): Promise<number | null> {
  const symbol = `${asset}/${quote}`;
  const { ex, id } = await client({ authed: true, userId });
  if (!(ex.markets ?? {})[symbol]) return null;
  try {
    const trades = await cached(`mytrades:${id}:${symbol}`, 60_000, () => withBackoff(() => ex.fetchMyTrades(symbol, undefined, 500)));
    let qty = 0;
    let cost = 0;
    for (const t of [...trades].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))) {
      const a = num(t.amount);
      const p = num(t.price);
      if (t.side === "buy") {
        qty += a;
        cost += a * p;
      } else if (qty > 0) {
        const avg = cost / qty;
        const sold = Math.min(a, qty);
        qty -= sold;
        cost -= sold * avg;
      }
    }
    return qty > 0 ? cost / qty : null;
  } catch {
    return null;
  }
}

export async function testZebpay(userId: string) {
  const out: { publicOk: boolean; privateOk: boolean | null; message: string } = { publicOk: false, privateOk: null, message: "" };
  try {
    const { ex } = await client({ authed: false });
    const sym = (ex.markets ?? {})["BTC/INR"] ? "BTC/INR" : Object.keys(ex.markets ?? {})[0];
    await withBackoff(() => ex.fetchTicker(sym));
    out.publicOk = true;
  } catch (e) {
    out.message = e instanceof Error ? e.message : "Public API failed";
    return out;
  }
  if (!zebpayCreds(userId)) {
    out.message = "Public market API reachable. No API key configured, so private access was not tested.";
    return out;
  }
  try {
    await liveBalances(userId);
    out.privateOk = true;
    out.message = "Public and private (balance) endpoints OK.";
  } catch (e) {
    out.privateOk = false;
    out.message = e instanceof Error ? e.message : "Private API failed";
  }
  return out;
}
