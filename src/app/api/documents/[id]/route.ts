import { z } from "zod";
import { authed, readJson } from "@/lib/api";
import { deleteDocument } from "@/lib/services/documents";

export const DELETE = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { reason } = await readJson(req, z.object({ reason: z.string().trim().min(5).max(300) }));
  await deleteDocument(actor, params.id, reason);
  return { ok: true };
});
