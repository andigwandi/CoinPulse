import { z } from "zod";
import { analyze, latestInsight } from "@/lib/ai";
import { HttpError, handle, isDemo } from "@/lib/http";

export const dynamic = "force-dynamic";

// Returns the most recently stored analysis (no tokens spent).
export const GET = handle(async (req, ctx) => ({ result: latestInsight(ctx.userId, isDemo(req) ? "demo" : "live") }));

export const POST = handle(async (req, ctx) => {
  const p = z
    .object({ symbols: z.array(z.string().max(20)).max(12).optional(), force: z.boolean().optional() })
    .safeParse(await req.json().catch(() => ({})));
  if (!p.success) throw new HttpError(400, "Invalid request.");
  return { result: await analyze(isDemo(req), ctx.userId, p.data) };
});
