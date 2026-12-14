import { authed } from "@/lib/api";
import { lookupPincode } from "@/lib/services/pincode";

// Staff only. Returns { found: false } when the pincode is unknown or the lookup service is down.
export const GET = authed(["ADMIN", "COLLECTOR"], async ({ params }) => {
  const info = await lookupPincode(params.code ?? "");
  return info ? { found: true, ...info } : { found: false };
});
