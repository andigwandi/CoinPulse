import { handle, isDemo } from "@/lib/http";
import { getMarket } from "@/lib/market";

export const dynamic = "force-dynamic";

export const GET = handle(async (req, ctx) => getMarket(isDemo(req), ctx.userId));
