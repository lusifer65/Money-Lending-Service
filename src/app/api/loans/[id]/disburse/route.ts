import { authed, readForm } from "@/lib/api";
import { disburseSchema } from "@/lib/validation";
import { disburseLoan } from "@/lib/services/loans";

export const POST = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { fields, files } = await readForm(req);
  return disburseLoan(actor, params.id, disburseSchema.parse(fields), files.proof);
});
