import { z } from "zod";
import { authed, readJson } from "@/lib/api";
import { setCompanyAccountActive } from "@/lib/services/admin";

export const PATCH = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { active } = await readJson(req, z.object({ active: z.boolean() }));
  await setCompanyAccountActive(actor, params.id, active);
  return { ok: true };
});
