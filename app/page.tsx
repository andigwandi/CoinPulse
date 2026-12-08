"use client";

import { useState } from "react";
import { AiFeed } from "@/components/ai-feed";
import { ChatDrawer } from "@/components/chat-drawer";
import { CoinDetail, FlowMonitor, Movers, WhaleAlerts } from "@/components/flow-monitor";
import { PortfolioCard } from "@/components/portfolio-card";
import { usePrefs } from "@/components/providers";

export default function Dashboard() {
  const [selected, setSelected] = useState<string | null>(null);
  const { demo } = usePrefs();
  return (
    <div className="space-y-6">
      {demo && (
        <div className="rounded-md border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-300">
          Demo data mode: all figures are simulated. Add your keys in Settings and switch off “Demo data” to go live.
        </div>
      )}
      <PortfolioCard />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <FlowMonitor selected={selected} onSelect={setSelected} />
          <CoinDetail symbol={selected} />
        </div>
        <div className="space-y-6">
          <Movers onSelect={setSelected} />
          <WhaleAlerts />
        </div>
      </div>
      <AiFeed />
      <ChatDrawer />
    </div>
  );
}
