import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";

let mockUserId: string | null = null;

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({ userId: mockUserId })),
}));

const { handle, HttpError } = await import("@/lib/http");

function req(path: string, init?: RequestInit) {
  return new Request(`http://localhost${path}`, init);
}

describe("handle()", () => {
  afterEach(() => {
    mockUserId = null;
  });

  it("returns 401 when there is no signed-in user", async () => {
    const route = handle(async () => ({ ok: true }));
    const res = await route(req("/api/whatever"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toMatch(/sign in/i);
  });

  it("passes the userId through ctx and returns the handler's JSON result", async () => {
    mockUserId = "user_123";
    const route = handle(async (_req, ctx) => ({ userId: ctx.userId }));
    const res = await route(req("/api/whatever"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: "user_123" });
  });

  it("maps a thrown HttpError to its status/code", async () => {
    mockUserId = "user_123";
    const route = handle(async () => {
      throw new HttpError(403, "Admin access required", "FORBIDDEN");
    });
    const res = await route(req("/api/admin/stats"));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("Admin access required");
    expect(body.code).toBe("FORBIDDEN");
  });

  it("maps an unexpected thrown error to a 500", async () => {
    mockUserId = "user_123";
    const route = handle(async () => {
      throw new Error("boom");
    });
    const res = await route(req("/api/whatever"));
    expect(res.status).toBe(500);
  });

  it("blocks a cross-site mutating request", async () => {
    mockUserId = "user_123";
    const route = handle(async () => ({ ok: true }));
    const res = await route(req("/api/settings", { method: "POST", headers: { "sec-fetch-site": "cross-site" } }));
    expect(res.status).toBe(403);
  });

  it("logs every request (success and failure) to request_log", async () => {
    mockUserId = "user_log_test";
    const before = db().prepare("SELECT COUNT(*) AS n FROM request_log WHERE user_id = ?").get("user_log_test") as { n: number };
    const route = handle(async () => ({ ok: true }));
    await route(req("/api/logged"));
    const after = db().prepare("SELECT COUNT(*) AS n FROM request_log WHERE user_id = ?").get("user_log_test") as { n: number };
    expect(after.n).toBe(before.n + 1);
  });
});
