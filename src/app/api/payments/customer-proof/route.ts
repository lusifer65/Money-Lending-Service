import { authed, readForm } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { customerProofSchema } from "@/lib/validation";
import { submitCustomerProof } from "@/lib/services/payments";

export const POST = authed(["CUSTOMER"], async ({ req, actor }) => {
  await rateLimit(`proof:${actor.user.id}`, 10, 60 * 60);
  const { fields, files } = await readForm(req);
  return submitCustomerProof(actor, customerProofSchema.parse(fields), files.proof);
});
