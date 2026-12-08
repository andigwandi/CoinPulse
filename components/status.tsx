"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import Link from "next/link";
import { ApiError } from "@/lib/api";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 p-4 text-sm text-zinc-500">
      <Loader2 className="h-4 w-4 animate-spin" /> {label}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  const e = error as ApiError;
  return (
    <div className="flex items-start gap-2 rounded-md border border-rose-900/60 bg-rose-950/30 p-3 text-sm text-rose-300">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        {e?.message ?? "Something went wrong."}
        {e?.code === "NOT_CONFIGURED" && (
          <>
            {" "}
            <Link href="/settings" className="underline">
              Open Settings
            </Link>{" "}
            or switch on Demo data.
          </>
        )}
      </div>
    </div>
  );
}
