import { authed, readJson } from "@/lib/api";
import { collectorUpdateSchema } from "@/lib/validation";
import { updateCollector } from "@/lib/services/admin";

export const PATCH = authed(["ADMIN"], async ({ req, params, actor }) => {
  await updateCollector(actor, params.id, await readJson(req, collectorUpdateSchema));
  return { ok: true };
});
