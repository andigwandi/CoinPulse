import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { logRequest } from "@/lib/requestLog";

describe("logRequest", () => {
  it("inserts a row into request_log", () => {
    logRequest({ userId: "user_1", method: "GET", path: "/api/market", status: 200, durationMs: 42 });
    const row = db()
      .prepare("SELECT * FROM request_log WHERE user_id = ? ORDER BY ts DESC LIMIT 1")
      .get("user_1") as { method: string; path: string; status: number; duration_ms: number };
    expect(row.method).toBe("GET");
    expect(row.path).toBe("/api/market");
    expect(row.status).toBe(200);
    expect(row.duration_ms).toBe(42);
  });

  it("accepts a null user id for unauthenticated/unknown requests", () => {
    expect(() => logRequest({ userId: null, method: "GET", path: "/", status: 307, durationMs: 1 })).not.toThrow();
  });

  it("never throws, even if given unusual input", () => {
    // @ts-expect-error intentionally malformed to exercise the catch-all
    expect(() => logRequest({ userId: "u", method: "GET", path: "/x", status: "oops", durationMs: 1 })).not.toThrow();
  });
});
