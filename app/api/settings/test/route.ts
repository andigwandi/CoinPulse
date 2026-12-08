import { z } from "zod";
import { testOpenAI } from "@/lib/ai";
import { HttpError, handle } from "@/lib/http";
import { testZebpay } from "@/lib/zebpay";

export const dynamic = "force-dynamic";

export const POST = handle(async (req, ctx) => {
  const { target } = z.object({ target: z.enum(["zebpay", "openai"]) }).parse(await req.json().catch(() => ({})));
  if (target === "zebpay") {
    const r = await testZebpay(ctx.userId);
    return { ok: r.publicOk && r.privateOk !== false, ...r };
  }
  try {
    const r = await testOpenAI(ctx.userId);
    return { ok: true, message: `OpenAI key valid; model ${r.model} is accessible.` };
  } catch (e) {
    if (e instanceof HttpError) throw e;
    const status = (e as { status?: number }).status;
    return { ok: false, message: status === 401 ? "OpenAI rejected the key (401)." : status === 404 ? "Key is valid but the selected model is not available to it." : `OpenAI error: ${(e as Error).message.slice(0, 160)}` };
  }
});
