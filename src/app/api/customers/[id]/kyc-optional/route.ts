import { authed, readJson } from "@/lib/api";
import { kycOptionalSchema } from "@/lib/validation";
import { setKycOptional } from "@/lib/services/customers";

// Admin only: make a required KYC document optional (or required again) for this customer.
export const POST = authed(["ADMIN"], async ({ req, params, actor }) => {
  const { type, optional } = await readJson(req, kycOptionalSchema);
  return setKycOptional(actor, params.id, type, optional);
});
