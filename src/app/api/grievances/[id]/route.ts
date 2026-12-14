import { authed, readJson } from "@/lib/api";
import { grievanceResolveSchema } from "@/lib/validation";
import { resolveGrievance } from "@/lib/services/admin";

export const PATCH = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { response } = await readJson(req, grievanceResolveSchema);
  await resolveGrievance(actor, params.id, response);
  return { ok: true };
});
