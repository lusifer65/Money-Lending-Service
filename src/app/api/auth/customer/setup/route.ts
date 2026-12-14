import { open, readJson } from "@/lib/api";
import { passwordSetupSchema } from "@/lib/validation";
import { setupCustomerPassword } from "@/lib/services/auth";

export const POST = open(async ({ req, meta }) => {
  const { mobile, code, password } = await readJson(req, passwordSetupSchema);
  return setupCustomerPassword(mobile, code, password, meta);
});
