import { z } from "zod";
import { OPENAI_MODELS, setSetting, settingsView } from "@/lib/config";
import { HttpError, handle } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handle(async (_req, ctx) => settingsView(ctx.userId));

const Body = z.object({
  zebpayKey: z.string().max(200).nullish(),
  zebpaySecret: z.string().max(400).nullish(),
  openaiKey: z.string().max(300).nullish(),
  openaiModel: z.enum(OPENAI_MODELS).optional(),
  watchlist: z.string().max(300).optional(),
  clear: z.array(z.enum(["zebpayKey", "zebpaySecret", "openaiKey"])).optional(),
});

export const POST = handle(async (req, ctx) => {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, "Invalid settings payload.");
  const b = parsed.data;
  // Empty strings mean "leave unchanged"; use `clear` to remove a UI override.
  for (const k of ["zebpayKey", "zebpaySecret", "openaiKey"] as const) {
    const v = b[k]?.trim();
    if (v) setSetting(ctx.userId, k, v);
  }
  b.clear?.forEach((k) => setSetting(ctx.userId, k, null));
  if (b.openaiModel) setSetting(ctx.userId, "openaiModel", b.openaiModel);
  if (b.watchlist !== undefined) setSetting(ctx.userId, "watchlist", b.watchlist.trim() || null);
  return settingsView(ctx.userId);
});
