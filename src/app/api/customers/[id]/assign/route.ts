import { z } from "zod";
import { authed, readJson } from "@/lib/api";
import { assignCollector } from "@/lib/services/customers";

export const POST = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { collectorId } = await readJson(req, z.object({ collectorId: z.string().cuid() }));
  await assignCollector(actor, params.id, collectorId);
  return { ok: true };
});
