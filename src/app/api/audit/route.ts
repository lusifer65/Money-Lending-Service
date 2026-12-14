import { authed } from "@/lib/api";
import { listAudit } from "@/lib/services/admin";

export const GET = authed(["ADMIN"], async ({ req }) => {
  const sp = req.nextUrl.searchParams;
  return listAudit({
    entityType: sp.get("entityType") ?? undefined, action: sp.get("action") ?? undefined,
    actorId: sp.get("actorId") ?? undefined, entityId: sp.get("entityId") ?? undefined, page: Number(sp.get("page") ?? 1),
  });
});
