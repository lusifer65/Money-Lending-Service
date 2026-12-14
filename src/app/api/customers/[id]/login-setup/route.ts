import { authed } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { issueCustomerSetupCode } from "@/lib/services/customers";

// Admin or the customer's own collector; every code issued is audited (the code itself is not logged).
export const POST = authed(["ADMIN", "COLLECTOR"], async ({ params, actor }) => {
  await rateLimit(`setupcode:issue:${actor.user.id}`, 20, 60 * 60);
  return issueCustomerSetupCode(actor, params.id);
});
