"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { usePrefs } from "@/components/providers";
import { api } from "./api";
import type { AnalysisResult } from "./ai";
import type { MarketResponse, PortfolioResponse } from "./types";

export function useMarket() {
  const { demo, ready } = usePrefs();
  return useQuery({
    queryKey: ["market", demo],
    queryFn: () => api<MarketResponse>("/api/market", { demo }),
    enabled: ready,
    refetchInterval: 8_000,
    placeholderData: (prev) => prev,
  });
}

export function usePortfolio() {
  const { demo, ready } = usePrefs();
  return useQuery({
    queryKey: ["portfolio", demo],
    queryFn: () => api<PortfolioResponse>("/api/portfolio", { demo }),
    enabled: ready,
    refetchInterval: 10_000,
    placeholderData: (prev) => prev,
  });
}

export function useHistory() {
  const { demo, ready } = usePrefs();
  return useQuery({
    queryKey: ["history", demo],
    queryFn: () => api<{ points: { ts: number; totalInr: number }[] }>("/api/history", { demo }),
    enabled: ready,
    refetchInterval: 60_000,
  });
}

export function useInsights() {
  const { demo, ready } = usePrefs();
  const qc = useQueryClient();
  const latest = useQuery({
    queryKey: ["insights", demo],
    queryFn: () => api<{ result: AnalysisResult | null }>("/api/analyze", { demo }),
    enabled: ready,
  });
  const run = useMutation({
    mutationFn: (force: boolean) => api<{ result: AnalysisResult }>("/api/analyze", { demo, method: "POST", body: { force } }),
    onSuccess: (d) => qc.setQueryData(["insights", demo], d),
  });
  return { latest, run };
}
