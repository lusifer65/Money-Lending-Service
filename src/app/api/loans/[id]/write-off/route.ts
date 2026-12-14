import { z } from "zod";
import { authed, readJson } from "@/lib/api";
import { writeOffLoan } from "@/lib/services/loans";

export const POST = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { reason } = await readJson(req, z.object({ reason: z.string().trim().min(5).max(500) }));
  await writeOffLoan(actor, params.id, reason);
  return { ok: true };
});
