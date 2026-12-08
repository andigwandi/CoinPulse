import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { setSetting } from "@/lib/config";

type MockClerkUser = {
  id: string;
  emailAddresses: { id: string; emailAddress: string }[];
  primaryEmailAddressId: string;
  firstName: string | null;
  lastName: string | null;
  createdAt: number;
  lastActiveAt: number | null;
};

let mockCurrentUser: MockClerkUser | null = null;
let mockUserList: MockClerkUser[] = [];

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: vi.fn(async () => mockCurrentUser),
  clerkClient: vi.fn(async () => ({
    users: {
      getUserList: vi.fn(async () => ({ data: mockUserList, totalCount: mockUserList.length })),
    },
  })),
}));

const { isAdminEmail, isAdmin, requireAdmin, adminStats } = await import("@/lib/admin");
const { HttpError } = await import("@/lib/http");

function clerkUser(overrides: Partial<MockClerkUser> & { id: string; email: string }): MockClerkUser {
  return {
    id: overrides.id,
    emailAddresses: [{ id: "idn_1", emailAddress: overrides.email }],
    primaryEmailAddressId: "idn_1",
    firstName: overrides.firstName ?? null,
    lastName: overrides.lastName ?? null,
    createdAt: overrides.createdAt ?? Date.now(),
    lastActiveAt: overrides.lastActiveAt ?? null,
  };
}

describe("isAdminEmail", () => {
  it("matches an allowlisted email case-insensitively", () => {
    expect(isAdminEmail("Admin@Example.com")).toBe(true);
  });

  it("rejects a non-allowlisted email", () => {
    expect(isAdminEmail("someone@else.com")).toBe(false);
  });

  it("rejects null/undefined", () => {
    expect(isAdminEmail(null)).toBe(false);
    expect(isAdminEmail(undefined)).toBe(false);
  });
});

describe("isAdmin / requireAdmin", () => {
  beforeEach(() => {
    mockCurrentUser = null;
  });

  it("is false when no user is signed in", async () => {
    expect(await isAdmin()).toBe(false);
  });

  it("is true when the signed-in user's email is allowlisted", async () => {
    mockCurrentUser = clerkUser({ id: "user_admin", email: "admin@example.com" });
    expect(await isAdmin()).toBe(true);
  });

  it("is false for a signed-in non-admin user", async () => {
    mockCurrentUser = clerkUser({ id: "user_regular", email: "regular@example.com" });
    expect(await isAdmin()).toBe(false);
  });

  it("requireAdmin throws a 403 HttpError for a non-admin", async () => {
    mockCurrentUser = clerkUser({ id: "user_regular", email: "regular@example.com" });
    await expect(requireAdmin()).rejects.toBeInstanceOf(HttpError);
    try {
      await requireAdmin();
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(HttpError);
      expect((e as InstanceType<typeof HttpError>).status).toBe(403);
    }
  });

  it("requireAdmin resolves without throwing for an admin", async () => {
    mockCurrentUser = clerkUser({ id: "user_admin", email: "admin@example.com" });
    await expect(requireAdmin()).resolves.toBeUndefined();
  });
});

describe("adminStats", () => {
  it("aggregates user counts, credential configuration, and request metrics", async () => {
    mockUserList = [
      clerkUser({ id: "user_a", email: "a@example.com" }),
      clerkUser({ id: "user_b", email: "b@example.com" }),
    ];
    setSetting("user_a", "zebpayKey", "k");
    setSetting("user_a", "zebpaySecret", "s");
    setSetting("user_b", "openaiKey", "sk-test");

    const now = Date.now();
    const log = db().prepare("INSERT INTO request_log (ts, user_id, method, path, status, duration_ms) VALUES (?,?,?,?,?,?)");
    log.run(now - 1000, "user_a", "GET", "/api/market", 200, 50);
    log.run(now - 2000, "user_a", "GET", "/api/market", 200, 70);
    log.run(now - 3000, "user_b", "GET", "/api/settings", 500, 30);

    const stats = await adminStats();
    expect(stats.totalUsers).toBe(2);
    expect(stats.usersWithZebpay).toBe(1);
    expect(stats.usersWithOpenai).toBe(1);
    expect(stats.requests.total24h).toBeGreaterThanOrEqual(3);
    expect(stats.requests.errors24h).toBeGreaterThanOrEqual(1);

    const userA = stats.users.find((u) => u.id === "user_a");
    expect(userA?.hasZebpay).toBe(true);
    expect(userA?.requests30d).toBe(2);

    const userB = stats.users.find((u) => u.id === "user_b");
    expect(userB?.hasOpenai).toBe(true);
  });
});
