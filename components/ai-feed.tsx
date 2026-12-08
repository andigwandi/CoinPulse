"use client";

import { Bot, RefreshCw, Target, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { useInsights } from "@/lib/hooks";
import { usePrefs } from "./providers";
import { cn, fmtPrice, timeAgo } from "@/lib/utils";
import { ErrorBox, Loading } from "./status";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "./ui/primitives";

const sentimentUi = {
  bullish: { tone: "green", Icon: TrendingUp },
  bearish: { tone: "red", Icon: TrendingDown },
  neutral: { tone: "zinc", Icon: Minus },
} as const;

export function AiFeed() {
  const { demo } = usePrefs();
  const { latest, run } = useInsights();
  const result = run.data?.result ?? latest.data?.result ?? null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Bot className="mr-1 inline h-4 w-4 text-sky-400" />
          AI opportunity &amp; risk feed
        </CardTitle>
        <div className="flex items-center gap-3">
          {result && (
            <span className="text-xs text-zinc-500">
              {result.model} · {timeAgo(result.ts)}
            </span>
          )}
          <Button size="sm" onClick={() => run.mutate(true)} disabled={run.isPending}>
            <RefreshCw className={cn("h-3.5 w-3.5", run.isPending && "animate-spin")} />
            {result ? "Re-analyze" : "Run analysis"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {run.isError && <ErrorBox error={run.error} />}
        {latest.isLoading && <Loading />}
        {!result && !latest.isLoading && !run.isPending && (
          <p className="text-sm text-zinc-500">
            {demo ? "Run the demo analysis to preview the feed." : "Runs one OpenAI request across your watchlist (cost-controlled: results are cached for 5 minutes)."}
          </p>
        )}
        {run.isPending && <Loading label="Analysing market context…" />}
        {result && (
          <>
            <p className="text-sm text-zinc-300">{result.summary}</p>
            <div className="grid gap-3 md:grid-cols-2">
              {result.insights.map((i) => {
                const { tone, Icon } = sentimentUi[i.sentiment];
                return (
                  <div key={i.symbol} className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950/50 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{i.symbol}</span>
                      <Badge tone={tone}>
                        <Icon className="mr-1 h-3 w-3" />
                        {i.sentiment} · {Math.round(i.confidence)}%
                      </Badge>
                    </div>
                    <p className="text-sm text-zinc-300">{i.flowInterpretation}</p>
                    {i.setup ? (
                      <div className="tabular rounded-md bg-zinc-900 p-2 text-xs">
                        <div className="mb-1 flex items-center gap-1 font-medium text-zinc-300">
                          <Target className="h-3 w-3" /> Analytical setup (long)
                        </div>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-zinc-400">
                          <span>Entry zone</span>
                          <span className="text-right text-zinc-200">
                            {fmtPrice(i.setup.entryLow, i.symbol)} – {fmtPrice(i.setup.entryHigh, i.symbol)}
                          </span>
                          <span>Take profit</span>
                          <span className="text-right text-emerald-400">{fmtPrice(i.setup.takeProfit, i.symbol)}</span>
                          <span>Stop loss</span>
                          <span className="text-right text-rose-400">{fmtPrice(i.setup.stopLoss, i.symbol)}</span>
                          <span>Risk / reward</span>
                          <span className="text-right text-zinc-200">{i.riskReward ? `1 : ${i.riskReward}` : "—"}</span>
                        </div>
                        <p className="mt-1 text-zinc-500">{i.setup.rationale}</p>
                      </div>
                    ) : (
                      <div className="text-xs text-zinc-600">No long setup right now.</div>
                    )}
                    {i.holdingNote && <p className="text-xs text-sky-300">Your position: {i.holdingNote}</p>}
                    {i.risks.length > 0 && <ul className="list-inside list-disc text-xs text-amber-400/80">{i.risks.slice(0, 3).map((r) => <li key={r}>{r}</li>)}</ul>}
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-zinc-600">{result.disclaimer}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
