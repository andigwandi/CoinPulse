"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Key, ShieldCheck, Users } from "lucide-react";
import { ErrorBox, Loading } from "@/components/status";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import type { AdminStats } from "@/lib/admin";

function StatCard({ icon: Icon, label, value, hint }: { icon: typeof Users; label: string; value: string | number; hint?: string }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-4">
        <div className="rounded-lg bg-zinc-800 p-2">
          <Icon className="h-4 w-4 text-emerald-400" />
        </div>
        <div>
          <div className="text-xs text-zinc-400">{label}</div>
          <div className="text-xl font-semibold text-zinc-100">{value}</div>
          {hint && <div className="text-xs text-zinc-500">{hint}</div>}
        </div>
      </CardContent>
    </Card>
  );
}

function relTime(ts: number | null) {
  if (!ts) return "never";
  const mins = Math.round((Date.now() - ts) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function AdminDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => api<AdminStats>("/api/admin/stats"),
    refetchInterval: 60_000,
  });

  if (isLoading) return <Loading label="Loading admin stats…" />;
  if (error || !data) return <ErrorBox error={error} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-zinc-100">Admin</h1>
        <p className="text-sm text-zinc-500">App-wide usage and health. Visible only to allowlisted admins.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={Users} label="Total users" value={data.totalUsers} />
        <StatCard icon={Key} label="With ZebPay keys" value={data.usersWithZebpay} />
        <StatCard icon={ShieldCheck} label="With OpenAI keys" value={data.usersWithOpenai} />
        <StatCard icon={AlertTriangle} label="Errors (24h)" value={data.requests.errors24h} hint={`${data.requests.total24h} requests / 24h`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Request volume</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-zinc-400">Last 24h</span><span>{data.requests.total24h}</span></div>
            <div className="flex justify-between"><span className="text-zinc-400">Last 7d</span><span>{data.requests.total7d}</span></div>
            <div className="flex justify-between"><span className="text-zinc-400">Last 30d</span><span>{data.requests.total30d}</span></div>
            <div className="flex justify-between"><span className="text-zinc-400">Avg latency (24h)</span><span>{data.requests.avgDurationMs24h} ms</span></div>
            <div className="mt-3 flex h-16 items-end gap-0.5">
              {data.dailyRequests.map((d) => {
                const max = Math.max(...data.dailyRequests.map((x) => x.count), 1);
                return <div key={d.day} title={`${d.day}: ${d.count} req, ${d.errors} errors`} className="flex-1 rounded-t bg-emerald-600/60" style={{ height: `${Math.max(4, (d.count / max) * 100)}%` }} />;
              })}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top routes (30d)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            {data.topRoutes.length === 0 && <p className="text-zinc-500">No requests logged yet.</p>}
            {data.topRoutes.map((r) => (
              <div key={r.path} className="flex items-center justify-between gap-2">
                <code className="truncate text-xs text-zinc-300">{r.path}</code>
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  <span>{r.count} req</span>
                  <span>{r.avgDurationMs}ms</span>
                  {r.errors > 0 && <Badge tone="red">{r.errors} err</Badge>}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Users ({data.users.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b border-zinc-800 text-xs text-zinc-500">
              <tr>
                <th className="px-4 py-2 text-left font-medium">User</th>
                <th className="px-4 py-2 text-left font-medium">Joined</th>
                <th className="px-4 py-2 text-left font-medium">Last active</th>
                <th className="px-4 py-2 text-left font-medium">ZebPay</th>
                <th className="px-4 py-2 text-left font-medium">OpenAI</th>
                <th className="px-4 py-2 text-left font-medium">Requests (30d)</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} className="border-b border-zinc-900 last:border-0">
                  <td className="px-4 py-2">
                    <div className="text-zinc-200">{u.name ?? "—"}</div>
                    <div className="text-xs text-zinc-500">{u.email ?? u.id}</div>
                  </td>
                  <td className="px-4 py-2 text-zinc-400">{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-2 text-zinc-400">{relTime(u.lastActiveAt)}</td>
                  <td className="px-4 py-2">{u.hasZebpay ? <Badge tone="green">Connected</Badge> : <Badge>Not set</Badge>}</td>
                  <td className="px-4 py-2">{u.hasOpenai ? <Badge tone="green">Connected</Badge> : <Badge>Not set</Badge>}</td>
                  <td className="px-4 py-2 text-zinc-300">{u.requests30d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
