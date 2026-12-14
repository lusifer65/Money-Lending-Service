import { authed, readForm } from "@/lib/api";
import { paymentSchema } from "@/lib/validation";
import { listPendingPayments, recordPayment } from "@/lib/services/payments";

export const GET = authed(["ADMIN", "COLLECTOR"], async ({ actor }) => ({ pending: await listPendingPayments(actor.user) }));

export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, actor }) => {
  const { fields, files } = await readForm(req);
  return recordPayment(actor, paymentSchema.parse(fields), files.proof);
});
