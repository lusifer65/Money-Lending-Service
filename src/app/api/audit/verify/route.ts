import { authed } from "@/lib/api";
import { verifyAuditChain } from "@/lib/audit";

export const GET = authed(["ADMIN"], async () => {
  const brokenAt = await verifyAuditChain();
  return { intact: brokenAt === null, brokenAt };
});
