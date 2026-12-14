import { authed, readJson } from "@/lib/api";
import { passwordChangeSchema } from "@/lib/validation";
import { changeCustomerPassword } from "@/lib/services/auth";

export const POST = authed(["CUSTOMER"], async ({ req, actor }) => {
  const { current, password } = await readJson(req, passwordChangeSchema);
  return changeCustomerPassword(actor, current, password);
});
