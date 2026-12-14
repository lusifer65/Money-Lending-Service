import { authed, readJson } from "@/lib/api";
import { paymentDateSchema } from "@/lib/validation";
import { changePaymentDate } from "@/lib/services/payments";

// Admin only: correct the date a payment was received on (audited with a reason).
export const POST = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { paidOn, reason } = await readJson(req, paymentDateSchema);
  return changePaymentDate(actor, params.id, paidOn, reason);
});
