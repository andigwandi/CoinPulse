import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { db } from "./db";
import { HttpError } from "./http";

function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** True if the given email belongs to an allowlisted admin (comma-separated `ADMIN_EMAILS` env var). */
export function isAdminEmail(email: string | null | undefined): boolean {
  return !!email && adminEmails().includes(email.toLowerCase());
}

/** Whether the currently signed-in user (if any) is an admin. Safe to call from Server Components. */
export async function isAdmin(): Promise<boolean> {
  const user = await currentUser();
  const email = user?.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)?.emailAddress ?? user?.emailAddresses[0]?.emailAddress;
  return isAdminEmail(email);
}

/** Throws a 403 unless the signed-in user is an admin. Use at the top of admin-only API routes. */
export async function requireAdmin() {
  if (!(await isAdmin())) throw new HttpError(403, "Admin access required");
}

export interface AdminUserRow {
  id: string;
  email: string | null;
  name: string | null;
  createdAt: number;
  lastActiveAt: number | null;
  hasZebpay: boolean;
  hasOpenai: boolean;
  requests30d: number;
}

export interface AdminStats {
  totalUsers: number;
  usersWithZebpay: number;
  usersWithOpenai: number;
  requests: { total24h: number; total7d: number; total30d: number; errors24h: number; avgDurationMs24h: number };
  topRoutes: { path: string; count: number; errors: number; avgDurationMs: number }[];
  dailyRequests: { day: string; count: number; errors: number }[];
  users: AdminUserRow[];
}

const DAY_MS = 86_400_000;

export async function adminStats(): Promise<AdminStats> {
  const client = await clerkClient();
  const { data: clerkUsers, totalCount } = await client.users.getUserList({ limit: 200, orderBy: "-created_at" });

  const configuredRows = db().prepare("SELECT user_id, key FROM settings WHERE key IN ('zebpayKey', 'openaiKey')").all() as { user_id: string; key: string }[];
  const configured = new Map<string, Set<string>>();
  for (const row of configuredRows) {
    if (!configured.has(row.user_id)) configured.set(row.user_id, new Set());
    configured.get(row.user_id)!.add(row.key);
  }

  const now = Date.now();
  const since30d = now - 30 * DAY_MS;
  const requestRows = db()
    .prepare("SELECT ts, user_id, path, status, duration_ms FROM request_log WHERE ts >= ?")
    .all(since30d) as { ts: number; user_id: string | null; path: string; status: number; duration_ms: number }[];

  const requestsByUser = new Map<string, number>();
  const perRoute = new Map<string, { count: number; errors: number; totalMs: number }>();
  const perDay = new Map<string, { count: number; errors: number }>();
  let total24h = 0;
  let total7d = 0;
  let errors24h = 0;
  let durationSum24h = 0;
  const since24h = now - DAY_MS;
  const since7d = now - 7 * DAY_MS;

  for (const r of requestRows) {
    if (r.user_id) requestsByUser.set(r.user_id, (requestsByUser.get(r.user_id) ?? 0) + 1);

    const route = perRoute.get(r.path) ?? { count: 0, errors: 0, totalMs: 0 };
    route.count++;
    route.totalMs += r.duration_ms;
    if (r.status >= 400) route.errors++;
    perRoute.set(r.path, route);

    const day = new Date(r.ts).toISOString().slice(0, 10);
    const d = perDay.get(day) ?? { count: 0, errors: 0 };
    d.count++;
    if (r.status >= 400) d.errors++;
    perDay.set(day, d);

    if (r.ts >= since24h) {
      total24h++;
      durationSum24h += r.duration_ms;
      if (r.status >= 400) errors24h++;
    }
    if (r.ts >= since7d) total7d++;
  }

  const users: AdminUserRow[] = clerkUsers.map((u) => {
    const email = u.emailAddresses.find((e) => e.id === u.primaryEmailAddressId)?.emailAddress ?? u.emailAddresses[0]?.emailAddress ?? null;
    const flags = configured.get(u.id);
    return {
      id: u.id,
      email,
      name: [u.firstName, u.lastName].filter(Boolean).join(" ") || null,
      createdAt: u.createdAt,
      lastActiveAt: u.lastActiveAt ?? null,
      hasZebpay: !!flags?.has("zebpayKey"),
      hasOpenai: !!flags?.has("openaiKey"),
      requests30d: requestsByUser.get(u.id) ?? 0,
    };
  });

  return {
    totalUsers: totalCount,
    usersWithZebpay: users.filter((u) => u.hasZebpay).length,
    usersWithOpenai: users.filter((u) => u.hasOpenai).length,
    requests: {
      total24h,
      total7d,
      total30d: requestRows.length,
      errors24h,
      avgDurationMs24h: total24h ? Math.round(durationSum24h / total24h) : 0,
    },
    topRoutes: [...perRoute.entries()]
      .map(([path, v]) => ({ path, count: v.count, errors: v.errors, avgDurationMs: Math.round(v.totalMs / v.count) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 15),
    dailyRequests: [...perDay.entries()].map(([day, v]) => ({ day, ...v })).sort((a, b) => a.day.localeCompare(b.day)),
    users,
  };
}
