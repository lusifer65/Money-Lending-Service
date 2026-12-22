import { authed, readForm } from "@/lib/api";
import { disburseSchema } from "@/lib/validation";
import { disburseLoan } from "@/lib/services/loans";

export const POST = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { fields, fileLists } = await readForm(req, { maxBytes: 26 * 1024 * 1024 }); // up to 5 proofs of 5 MB
  return disburseLoan(actor, params.id, disburseSchema.parse(fields), fileLists.proof ?? []);
});
