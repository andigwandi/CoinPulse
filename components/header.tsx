"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { Activity, Eye, EyeOff, FlaskConical, LayoutDashboard, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePrefs } from "./providers";
import { Switch } from "./ui/primitives";
import { cn } from "@/lib/utils";

export function Header({ isAdmin = false }: { isAdmin?: boolean }) {
  const { demo, setDemo, hide, setHide } = usePrefs();
  const path = usePathname();
  const links: [string, string][] = [
    ["/", "Dashboard"],
    ["/settings", "Settings"],
    ...(isAdmin ? ([["/admin", "Admin"]] as [string, string][]) : []),
  ];
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <Activity className="h-5 w-5 text-emerald-400" /> CoinPulse
        </Link>
        <nav className="flex gap-1 text-sm">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className={cn("rounded-md px-3 py-1.5 hover:bg-zinc-800", path === href && "bg-zinc-800")}>
              {label === "Settings" && <Settings className="mr-1 inline h-3.5 w-3.5" />}
              {label === "Admin" && <LayoutDashboard className="mr-1 inline h-3.5 w-3.5" />}
              {label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-5 text-sm">
          <label className="flex items-center gap-2" title="Use generated demo data instead of ZebPay/OpenAI">
            <FlaskConical className={cn("h-4 w-4", demo ? "text-amber-400" : "text-zinc-500")} />
            Demo data
            <Switch checked={demo} onChange={setDemo} label="Demo data mode" />
          </label>
          <button onClick={() => setHide(!hide)} className="flex items-center gap-2 text-zinc-300 hover:text-white" aria-pressed={hide}>
            {hide ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {hide ? "Balances hidden" : "Hide balances"}
          </button>
          <Show when="signed-in">
            <UserButton />
          </Show>
          <Show when="signed-out">
            <SignInButton mode="modal">
              <button className="rounded-md bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500">Sign in</button>
            </SignInButton>
          </Show>
        </div>
      </div>
    </header>
  );
}
