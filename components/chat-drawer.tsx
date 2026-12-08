"use client";

import { useMutation } from "@tanstack/react-query";
import { MessageSquare, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { usePrefs } from "./providers";
import { Button, Input } from "./ui/primitives";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const SUGGESTIONS = ["How is my portfolio positioned?", "Which coin has the strongest buying pressure?", "Is BTC overbought right now?"];

export function ChatDrawer() {
  const { demo } = usePrefs();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  const send = useMutation({
    mutationFn: (history: Msg[]) => api<{ reply: string; model: string }>("/api/chat", { demo, method: "POST", body: { messages: history } }),
    onSuccess: (d) => setMsgs((m) => [...m, { role: "assistant", content: d.reply }]),
    onError: (e) => setMsgs((m) => [...m, { role: "assistant", content: `⚠️ ${(e as Error).message}` }]),
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, send.isPending]);

  const submit = (text: string) => {
    const t = text.trim();
    if (!t || send.isPending) return;
    const next = [...msgs, { role: "user" as const, content: t }];
    setMsgs(next);
    setInput("");
    send.mutate(next.filter((m) => !m.content.startsWith("⚠️")));
  };

  return (
    <>
      <Button className="fixed bottom-5 right-5 z-40 rounded-full shadow-lg" onClick={() => setOpen(true)}>
        <MessageSquare className="h-4 w-4" /> Ask AI
      </Button>
      <div className={cn("fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-zinc-800 bg-zinc-950 shadow-2xl transition-transform", open ? "translate-x-0" : "translate-x-full")} inert={!open}>
        <div className="flex items-center justify-between border-b border-zinc-800 p-4">
          <div>
            <div className="font-semibold">Ask AI about any coin</div>
            <div className="text-xs text-zinc-500">{demo ? "Demo mode — canned heuristics" : "Uses your portfolio + live ZebPay snapshot"}</div>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close chat">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
          {msgs.length === 0 && (
            <div className="space-y-2">
              <p className="text-zinc-500">Try:</p>
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => submit(s)} className="block w-full rounded-md border border-zinc-800 p-2 text-left text-zinc-300 hover:bg-zinc-900">
                  {s}
                </button>
              ))}
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={cn("whitespace-pre-wrap rounded-lg p-3", m.role === "user" ? "ml-8 bg-emerald-900/40" : "mr-8 bg-zinc-900")}>
              {m.content}
            </div>
          ))}
          {send.isPending && <div className="text-zinc-500">Thinking…</div>}
          <div ref={endRef} />
        </div>
        <form
          className="flex gap-2 border-t border-zinc-800 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
        >
          <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about BTC, ETH, your holdings…" maxLength={2000} />
          <Button type="submit" size="icon" disabled={send.isPending} aria-label="Send">
            <Send className="h-4 w-4" />
          </Button>
        </form>
        <p className="px-4 pb-3 text-[11px] text-zinc-600">Analytical commentary only — not financial advice.</p>
      </div>
    </>
  );
}
