import { authed, readJson } from "@/lib/api";
import { reviewPaymentSchema } from "@/lib/validation";
import { reviewPayment } from "@/lib/services/payments";

export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, params, actor }) => {
  const { action, note } = await readJson(req, reviewPaymentSchema);
  await reviewPayment(actor, params.id, action, note);
  return { ok: true };
});
