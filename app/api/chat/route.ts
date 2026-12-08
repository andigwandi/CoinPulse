import { z } from "zod";
import { chat } from "@/lib/ai";
import { HttpError, handle, isDemo } from "@/lib/http";

export const dynamic = "force-dynamic";

const Body = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(2000) }))
    .min(1)
    .max(20),
});

export const POST = handle(async (req, ctx) => {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Invalid chat payload.");
  return chat(isDemo(req), ctx.userId, p.data.messages);
});
