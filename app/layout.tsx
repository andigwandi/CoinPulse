import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
import { Header } from "@/components/header";
import { Providers } from "@/components/providers";
import { isAdmin } from "@/lib/admin";

export const metadata: Metadata = {
  title: "CoinPulse — ZebPay & AI Market Intelligence",
  description: "Personal ZebPay portfolio, live crowd-flow monitor and AI co-pilot",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const admin = await isAdmin();
  return (
    <ClerkProvider>
      <html lang="en" className="dark h-full antialiased">
        <body className="min-h-full bg-zinc-950 text-zinc-100">
          <Providers>
            <Header isAdmin={admin} />
            <main className="mx-auto w-full max-w-7xl px-4 py-6">{children}</main>
          </Providers>
        </body>
      </html>
    </ClerkProvider>
  );
}
