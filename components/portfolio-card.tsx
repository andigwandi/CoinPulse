"use client";

import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import { useHistory, usePortfolio } from "@/lib/hooks";
import { cn, fmtInr, fmtPct, fmtPrice, pnlColor } from "@/lib/utils";
import { ErrorBox, Loading } from "./status";
import { usePrefs } from "./providers";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/primitives";

export function PortfolioCard() {
  const { hide } = usePrefs();
  const { data, error, isLoading } = usePortfolio();
  const history = useHistory();
  const blur = hide ? "privacy-blur" : "";

  return (
    <Card>
      <CardHeader>
        <CardTitle>Portfolio</CardTitle>
        {data && <span className="text-xs text-zinc-500">{data.mode === "demo" ? "Demo data" : "ZebPay spot wallet"}</span>}
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && <Loading />}
        {error && !data && <ErrorBox error={error} />}
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1.2fr]">
              <div>
                <div className="text-xs text-zinc-500">Total value</div>
                <div className={cn("tabular text-2xl font-semibold", blur)}>{fmtInr(data.totalValueInr)}</div>
                <div className={cn("tabular text-xs text-zinc-400", blur)}>
                  {data.totalValueUsdt != null ? `≈ ${data.totalValueUsdt.toLocaleString("en-US", { maximumFractionDigits: 0 })} USDT` : ""}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-500">24h P&amp;L</div>
                <div className={cn("tabular text-2xl font-semibold", pnlColor(data.pnl24hInr))}>
                  <span className={blur}>{fmtInr(data.pnl24hInr)}</span>
                </div>
                <div className={cn("tabular text-xs", pnlColor(data.pnl24hPct))}>{fmtPct(data.pnl24hPct)}</div>
              </div>
              <div className="h-16">
                {(history.data?.points.length ?? 0) > 2 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={history.data!.points} className={blur}>
                      <YAxis hide domain={["auto", "auto"]} />
                      <Tooltip
                        contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", fontSize: 12 }}
                        labelFormatter={(t) => new Date(t as number).toLocaleTimeString()}
                        formatter={(v) => [hide ? "••••" : fmtInr(Number(v)), "Value"]}
                      />
                      <Area dataKey="totalInr" stroke="#34d399" fill="#34d39922" strokeWidth={1.5} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="pt-4 text-xs text-zinc-600">Value history builds up as snapshots are cached (every ~60s).</div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs text-zinc-500">
                  <tr>
                    <th className="py-1 font-normal">Asset</th>
                    <th className="py-1 text-right font-normal">Holding</th>
                    <th className="py-1 text-right font-normal">Price</th>
                    <th className="py-1 text-right font-normal">Value</th>
                    <th className="py-1 text-right font-normal">Avg buy</th>
                    <th className="py-1 text-right font-normal">Unrealised</th>
                    <th className="py-1 text-right font-normal">24h</th>
                  </tr>
                </thead>
                <tbody className="tabular divide-y divide-zinc-800/70">
                  <tr>
                    <td className="py-1.5 font-medium">INR</td>
                    <td className={cn("py-1.5 text-right", blur)} colSpan={3}>
                      {fmtInr(data.inrBalance, 2)}
                    </td>
                    <td colSpan={3} />
                  </tr>
                  {data.holdings.map((h) => (
                    <tr key={h.asset}>
                      <td className="py-1.5 font-medium">{h.asset}</td>
                      <td className={cn("py-1.5 text-right", blur)}>
                        {h.total.toLocaleString("en-IN", { maximumFractionDigits: 6 })}
                        {h.locked > 0 && <span className="ml-1 text-xs text-zinc-500">({h.locked} locked)</span>}
                      </td>
                      <td className="py-1.5 text-right">{fmtPrice(h.priceInr, "X/INR")}</td>
                      <td className={cn("py-1.5 text-right", blur)}>{fmtInr(h.valueInr)}</td>
                      <td className="py-1.5 text-right">{h.avgBuyInr ? fmtPrice(h.avgBuyInr, "X/INR") : "—"}</td>
                      <td className={cn("py-1.5 text-right", pnlColor(h.unrealizedPnlInr))}>
                        {h.unrealizedPnlPct != null ? (
                          <>
                            <span className={blur}>{fmtInr(h.unrealizedPnlInr)}</span> <span className="text-xs">({fmtPct(h.unrealizedPnlPct, 1)})</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={cn("py-1.5 text-right", pnlColor(h.change24hPct))}>{fmtPct(h.change24hPct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.warnings.map((w) => (
              <div key={w} className="text-xs text-amber-400">
                {w}
              </div>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
