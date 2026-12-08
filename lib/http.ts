import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { redact } from "./config";
import { logRequest } from "./requestLog";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export interface Ctx {
  userId: string;
}

/** Reject cross-site requests (CSRF / DNS-rebinding) for state-changing or key-using endpoints. */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin) {
    let oh: string;
    try {
      oh = new URL(origin).host;
    } catch {
      throw new HttpError(403, "Bad origin");
    }
    if (oh !== host) throw new HttpError(403, "Cross-origin request blocked");
  } else if (req.method !== "GET" && req.headers.get("sec-fetch-site") === "cross-site") {
    throw new HttpError(403, "Cross-origin request blocked");
  }
}

export function isDemo(req: Request): boolean {
  return new URL(req.url).searchParams.get("demo") === "1";
}

export function handle(fn: (req: Request, ctx: Ctx) => Promise<unknown>) {
  return async (req: Request) => {
    const started = Date.now();
    const { pathname } = new URL(req.url);
    let userId: string | null = null;
    let status = 200;
    try {
      assertSameOrigin(req);
      // `proxy.ts` (clerkMiddleware) already requires sign-in for every matched route; this is a
      // defense-in-depth check that also gives us the userId to scope data per user.
      ({ userId } = await auth());
      if (!userId) throw new HttpError(401, "Sign in required");
      const result = await fn(req, { userId });
      return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      status = e instanceof HttpError ? e.status : 500;
      const rawMessage = e instanceof Error ? e.message : "Unknown error";
      const message = (userId ? redact(userId, rawMessage) : rawMessage).slice(0, 300);
      return NextResponse.json(
        { error: message, code: e instanceof HttpError ? e.code : undefined },
        { status, headers: { "Cache-Control": "no-store" } },
      );
    } finally {
      logRequest({ userId, method: req.method, path: pathname, status, durationMs: Date.now() - started });
    }
  };
}
