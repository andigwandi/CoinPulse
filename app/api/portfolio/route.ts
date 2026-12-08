import { handle, isDemo } from "@/lib/http";
import { getPortfolio } from "@/lib/portfolio";

export const dynamic = "force-dynamic";

export const GET = handle(async (req, ctx) => getPortfolio(isDemo(req), ctx.userId));
