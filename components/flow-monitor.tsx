"use client";

import { Area, AreaChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, Flame, Waves } from "lucide-react";
import { useMarket } from "@/lib/hooks";
import type { CoinSnapshot, WindowFlow } from "@/lib/types";
import { cn, fmtCompact, fmtPct, fmtPrice, pnlColor, timeAgo } from "@/lib/utils";
import { ErrorBox, Loading } from "./status";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "./ui/primitives";

function FlowBar({ w, label }: { w: WindowFlow; label: string }) {
  const tone = w.buyPct >= 55 ? "text-emerald-400" : w.buyPct <= 45 ? "text-rose-400" : "text-zinc-400";
  return (
    <div className="min-w-[88px]">
      <div className="flex justify-between text-[10px] text-zinc-500">
        <span>{label}</span>
        <span className={cn("tabular font-medium", tone)}>{w.trades ? `${w.buyPct.toFixed(0)}% buy` : "no trades"}</span>
      </div>
      <div className="mt-0.5 flex h-1.5 overflow-hidden rounded bg-rose-500/70">
        <div className="bg-emerald-500" style={{ width: `${w.buyPct}%` }} />
      </div>
    </div>
  );
}

export function FlowMonitor({ selected, onSelect }: { selected: string | null; onSelect: (s: string) => void }) {
  const { data, error, isLoading } = useMarket();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Crowd flow — taker buy vs sell (ZebPay public trades)</CardTitle>
        {data && <span className="text-xs text-zinc-500">updated {timeAgo(data.ts)} · polls every 8s</span>}
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading && <Loading />}
        {error && !data && <ErrorBox error={error} />}
        {data?.warnings.map((w) => (
          <div key={w} className="text-xs text-amber-400">
            {w}
          </div>
        ))}
        {data && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-xs text-zinc-500">
                <tr>
                  <th className="py-1 font-normal">Pair</th>
                  <th className="py-1 text-right font-normal">Last</th>
                  <th className="py-1 text-right font-normal">24h</th>
                  <th className="px-3 py-1 font-normal">5m</th>
                  <th className="px-3 py-1 font-normal">15m</th>
                  <th className="px-3 py-1 font-normal">1h</th>
                  <th className="py-1 text-right font-normal">Book bias</th>
                  <th className="py-1 text-right font-normal">RSI</th>
                </tr>
              </thead>
              <tbody className="tabular divide-y divide-zinc-800/70">
                {data.coins.map((c) => (
                  <tr key={c.symbol} onClick={() => onSelect(c.symbol)} className={cn("cursor-pointer hover:bg-zinc-800/50", selected === c.symbol && "bg-zinc-800/70")}>
                    <td className="py-2 font-medium">{c.symbol}</td>
                    <td className="py-2 text-right">{fmtPrice(c.ticker.last, c.symbol)}</td>
                    <td className={cn("py-2 text-right", pnlColor(c.ticker.change24hPct))}>{fmtPct(c.ticker.change24hPct)}</td>
                    <td className="px-3 py-2">
                      <FlowBar w={c.flow["5m"]} label="5m" />
                    </td>
                    <td className="px-3 py-2">
                      <FlowBar w={c.flow["15m"]} label="15m" />
                    </td>
                    <td className="px-3 py-2">
                      <FlowBar w={c.flow["1h"]} label="1h" />
                    </td>
                    <td className={cn("py-2 text-right", c.book.imbalance > 0.15 ? "text-emerald-400" : c.book.imbalance < -0.15 ? "text-rose-400" : "text-zinc-400")}>
                      {c.book.imbalance > 0 ? "+" : ""}
                      {(c.book.imbalance * 100).toFixed(0)}%
                    </td>
                    <td className={cn("py-2 text-right", (c.indicators.rsi14 ?? 50) > 70 ? "text-rose-400" : (c.indicators.rsi14 ?? 50) < 30 ? "text-emerald-400" : "text-zinc-300")}>
                      {c.indicators.rsi14?.toFixed(0) ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-zinc-600">
              Flow uses the most recent public trades (~{Math.max(...data.coins.map((c) => c.flow.coverageMin), 0)} min of history available); short windows may be sparse. Book bias = bid vs ask notional within 1% of mid.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function CoinDetail({ symbol }: { symbol: string | null }) {
  const { data } = useMarket();
  const coin: CoinSnapshot | undefined = data?.coins.find((c) => c.symbol === symbol) ?? data?.coins[0];
  if (!coin) return null;
  const ind = coin.indicators;
  const series = coin.closes;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {coin.symbol} — price (15m) &amp; order book depth
        </CardTitle>
        <div className="flex gap-2 text-xs">
          <Badge tone={ind.trend === "up" ? "green" : ind.trend === "down" ? "red" : "zinc"}>EMA trend {ind.trend}</Badge>
          <Badge>EMA20 {fmtPrice(ind.ema20, coin.symbol)}</Badge>
          <Badge>EMA50 {fmtPrice(ind.ema50, coin.symbol)}</Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-4 lg:grid-cols-2">
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={series}>
              <CartesianGrid stroke="#27272a" vertical={false} />
              <XAxis dataKey="t" tickFormatter={(t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} tick={{ fill: "#71717a", fontSize: 11 }} minTickGap={40} />
              <YAxis domain={["auto", "auto"]} tick={{ fill: "#71717a", fontSize: 11 }} width={64} tickFormatter={(v) => fmtCompact(v)} />
              <Tooltip contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", fontSize: 12 }} labelFormatter={(t) => new Date(t as number).toLocaleString()} formatter={(v) => [fmtPrice(Number(v), coin.symbol), "Close"]} />
              <Line dataKey="c" stroke="#38bdf8" dot={false} strokeWidth={1.8} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={coin.book.depth}>
              <CartesianGrid stroke="#27272a" vertical={false} />
              <XAxis dataKey="price" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(v) => fmtCompact(v)} tick={{ fill: "#71717a", fontSize: 11 }} />
              <YAxis tick={{ fill: "#71717a", fontSize: 11 }} width={44} tickFormatter={(v) => fmtCompact(v)} />
              <Tooltip contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", fontSize: 12 }} formatter={(v, n) => [Number(v).toFixed(4), n === "bids" ? "Cum. bids" : "Cum. asks"]} labelFormatter={(p) => fmtPrice(Number(p), coin.symbol)} />
              <Area dataKey="bids" stroke="#10b981" fill="#10b98133" connectNulls={false} isAnimationActive={false} />
              <Area dataKey="asks" stroke="#f43f5e" fill="#f43f5e33" connectNulls={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-1 text-xs text-zinc-400 lg:col-span-2">
          <div className="flex items-center gap-1 font-medium text-zinc-300">
            <Waves className="h-3.5 w-3.5" /> Order-book walls
          </div>
          {coin.book.walls.length === 0 && <div>No unusually thick levels detected.</div>}
          {coin.book.walls.map((w) => (
            <div key={`${w.side}${w.price}`} className="tabular">
              <span className={w.side === "buy" ? "text-emerald-400" : "text-rose-400"}>{w.side === "buy" ? "Bid wall" : "Ask wall"}</span> at {fmtPrice(w.price, coin.symbol)} ({fmtPct(w.distancePct, 2)} from mid) — {w.multiple.toFixed(1)}× the typical level, ≈{fmtCompact(w.notional)} notional
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function WhaleAlerts() {
  const { data } = useMarket();
  return (
    <Card>
      <CardHeader>
        <CardTitle>🐋 Whale / large-order alerts</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {!data && <Loading />}
        {data && data.whaleAlerts.length === 0 && <div className="text-sm text-zinc-500">No outsized trades in the last hour.</div>}
        {data?.whaleAlerts.slice(0, 8).map((w) => (
          <div key={`${w.symbol}${w.ts}${w.cost}`} className="flex items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2">
              {w.side === "buy" ? <ArrowUp className="h-4 w-4 text-emerald-400" /> : <ArrowDown className="h-4 w-4 text-rose-400" />}
              <span className="font-medium">{w.symbol}</span>
              <Badge tone={w.side === "buy" ? "green" : "red"}>{w.side}</Badge>
            </div>
            <div className="tabular text-right text-xs text-zinc-400">
              {fmtCompact(w.cost)} <span className="text-zinc-600">({w.multiple.toFixed(0)}× typical)</span> · {timeAgo(w.ts)}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function Movers({ onSelect }: { onSelect: (s: string) => void }) {
  const { data } = useMarket();
  const ranked = [...(data?.coins ?? [])]
    .map((c) => ({ c, score: c.spike.ratio * (c.spike.direction === "flat" ? 0.5 : 1) + Math.abs(c.ticker.change24hPct) / 4 }))
    .sort((a, b) => b.score - a.score);
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Flame className="mr-1 inline h-4 w-4 text-amber-400" />
          Top movers &amp; volume spikes
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        {!data && <Loading />}
        {ranked.map(({ c }) => {
          const hot = c.spike.ratio >= 1.8;
          return (
            <button key={c.symbol} onClick={() => onSelect(c.symbol)} className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-zinc-800/60">
              <span className="font-medium">{c.symbol}</span>
              <span className="flex items-center gap-2">
                {hot ? (
                  <Badge tone={c.spike.direction === "buy" ? "green" : c.spike.direction === "sell" ? "red" : "amber"}>
                    {c.spike.direction === "buy" ? "buy surge" : c.spike.direction === "sell" ? "sell surge" : "volume spike"} {c.spike.ratio.toFixed(1)}×
                  </Badge>
                ) : (
                  <span className="text-xs text-zinc-600">{c.spike.ratio.toFixed(1)}× vol</span>
                )}
                <span className={cn("tabular w-16 text-right", pnlColor(c.ticker.change24hPct))}>{fmtPct(c.ticker.change24hPct)}</span>
              </span>
            </button>
          );
        })}
      </CardContent>
    </Card>
  );
}
