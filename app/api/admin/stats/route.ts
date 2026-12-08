import { adminStats, requireAdmin } from "@/lib/admin";
import { handle } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireAdmin();
  return adminStats();
});
