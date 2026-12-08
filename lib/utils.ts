import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const fmtInr = (n: number | null | undefined, digits = 0) =>
  n == null ? "—" : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits })}`;

export function fmtPrice(n: number | null | undefined, symbol?: string) {
  if (n == null) return "—";
  const prefix = symbol?.endsWith("/USDT") ? "$" : symbol?.endsWith("/INR") ? "₹" : "";
  const d = n >= 1000 ? 0 : n >= 10 ? 2 : n >= 1 ? 3 : 5;
  return `${prefix}${n.toLocaleString("en-IN", { maximumFractionDigits: d })}`;
}

export const fmtCompact = (n: number) => new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 2 }).format(n);

export const fmtPct = (n: number | null | undefined, d = 2) => (n == null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(d)}%`);

export const pnlColor = (n: number | null | undefined) => (n == null || n === 0 ? "text-zinc-400" : n > 0 ? "text-emerald-400" : "text-rose-400");

export const timeAgo = (ts: number) => {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 3600)}h ago`;
};
