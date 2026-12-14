import { open, readJson } from "@/lib/api";
import { customerLoginSchema } from "@/lib/validation";
import { customerPasswordLogin } from "@/lib/services/auth";

export const POST = open(async ({ req, meta }) => {
  const { mobile, password } = await readJson(req, customerLoginSchema);
  return customerPasswordLogin(mobile, password, meta);
});
