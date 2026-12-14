import { authed, readJson } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { grievanceSchema } from "@/lib/validation";
import { createGrievance, listGrievances } from "@/lib/services/admin";

export const GET = authed(["ADMIN", "CUSTOMER"], async ({ actor }) => ({ grievances: await listGrievances(actor) }));
export const POST = authed(["CUSTOMER"], async ({ req, actor }) => {
  await rateLimit(`grievance:${actor.user.id}`, 5, 24 * 60 * 60);
  return createGrievance(actor, await readJson(req, grievanceSchema));
});
