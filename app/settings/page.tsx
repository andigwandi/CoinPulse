"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, XCircle } from "lucide-react";
import { useState } from "react";
import { Loading } from "@/components/status";
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from "@/components/ui/primitives";
import { api } from "@/lib/api";

interface SettingsView {
  zebpayKey: { masked: string | null; source: string };
  zebpaySecret: { masked: string | null; source: string };
  openaiKey: { masked: string | null; source: string };
  openaiModel: string;
  watchlist: string[];
  models: string[];
}
type TestResult = { ok: boolean; message: string };

function SecretField({ label, field, view, value, onChange, onClear }: { label: string; field: "zebpayKey" | "zebpaySecret" | "openaiKey"; view: SettingsView; value: string; onChange: (v: string) => void; onClear: () => void }) {
  const f = view[field];
  return (
    <div className="space-y-1">
      <label className="text-sm text-zinc-300">{label}</label>
      <div className="flex gap-2">
        <Input type="password" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} placeholder={f.masked ? `${f.masked} (from ${f.source === "env" ? ".env.local" : "saved override"}) — type to replace` : "Not set"} />
        {f.source === "ui" && (
          <Button type="button" variant="outline" onClick={onClear}>
            Remove override
          </Button>
        )}
      </div>
    </div>
  );
}

function TestButton({ target }: { target: "zebpay" | "openai" }) {
  const t = useMutation({ mutationFn: () => api<TestResult>("/api/settings/test", { method: "POST", body: { target } }) });
  return (
    <div className="flex items-center gap-3">
      <Button type="button" variant="outline" onClick={() => t.mutate()} disabled={t.isPending}>
        {t.isPending ? "Testing…" : "Test connection"}
      </Button>
      {t.data && (
        <span className={`flex items-center gap-1 text-sm ${t.data.ok ? "text-emerald-400" : "text-rose-400"}`}>
          {t.data.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
          {t.data.message}
        </span>
      )}
      {t.isError && <span className="flex items-center gap-1 text-sm text-rose-400"><XCircle className="h-4 w-4" />{(t.error as Error).message}</span>}
    </div>
  );
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["settings"], queryFn: () => api<SettingsView>("/api/settings") });
  const [form, setForm] = useState({ zebpayKey: "", zebpaySecret: "", openaiKey: "", openaiModel: "", watchlist: "" });
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<SettingsView>("/api/settings", { method: "POST", body }),
    onSuccess: (d) => {
      qc.setQueryData(["settings"], d);
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "settings" });
      setForm({ zebpayKey: "", zebpaySecret: "", openaiKey: "", openaiModel: "", watchlist: "" });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  if (isLoading || !data) return <Loading />;
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <p className="text-sm text-zinc-400">
        These are <strong className="text-zinc-300">your</strong> credentials — only you can use them, and no one else (including other signed-in users) can see them. They&apos;re stored AES-256-GCM encrypted in a local database (<code className="rounded bg-zinc-800 px-1">.data/</code>), scoped to your account. Keys never reach the browser — only a masked tail is shown.
      </p>

      <Card>
        <CardHeader>
          <CardTitle>ZebPay (read-only key recommended)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <SecretField label="API key" field="zebpayKey" view={data} value={form.zebpayKey} onChange={set("zebpayKey")} onClear={() => save.mutate({ clear: ["zebpayKey"] })} />
          <SecretField label="API secret" field="zebpaySecret" view={data} value={form.zebpaySecret} onChange={set("zebpaySecret")} onClear={() => save.mutate({ clear: ["zebpaySecret"] })} />
          <div className="space-y-1">
            <label className="text-sm text-zinc-300">Watchlist (comma separated, max 12)</label>
            <Input value={form.watchlist || data.watchlist.join(", ")} onChange={(e) => set("watchlist")(e.target.value)} />
          </div>
          <TestButton target="zebpay" />
          <p className="text-xs text-zinc-500">Save first, then test — the test uses the stored credentials.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>OpenAI</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <SecretField label="API key" field="openaiKey" view={data} value={form.openaiKey} onChange={set("openaiKey")} onClear={() => save.mutate({ clear: ["openaiKey"] })} />
          <div className="space-y-1">
            <label className="text-sm text-zinc-300">Model</label>
            <select className="h-9 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm" value={form.openaiModel || data.openaiModel} onChange={(e) => set("openaiModel")(e.target.value)}>
              {data.models.map((m) => (
                <option key={m} value={m}>
                  {m}
                  {m === "gpt-4o-mini" ? " (cheapest, default)" : ""}
                </option>
              ))}
            </select>
          </div>
          <TestButton target="openai" />
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button
          onClick={() =>
            save.mutate({
              zebpayKey: form.zebpayKey,
              zebpaySecret: form.zebpaySecret,
              openaiKey: form.openaiKey,
              openaiModel: form.openaiModel || undefined,
              watchlist: form.watchlist || undefined,
            })
          }
          disabled={save.isPending}
        >
          Save settings
        </Button>
        {saved && <span className="text-sm text-emerald-400">Saved.</span>}
        {save.isError && <span className="text-sm text-rose-400">{(save.error as Error).message}</span>}
      </div>
    </div>
  );
}
