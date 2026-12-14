import { z } from "zod";
import { authed, readJson } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { revealSensitive } from "@/lib/services/customers";

const schema = z.object({ field: z.enum(["aadhaar", "pan", "bankAccount"]), reason: z.string().trim().min(5).max(200) });

// Admin only; every reveal is audited with a reason.
export const POST = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { field, reason } = await readJson(req, schema);
  await rateLimit(`reveal:${actor.user.id}`, 30, 60 * 60);
  const value = await revealSensitive(actor, params.id, field, reason);
  return { value };
});
