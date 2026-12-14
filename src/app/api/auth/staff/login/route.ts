import { open, readJson } from "@/lib/api";
import { staffLoginSchema } from "@/lib/validation";
import { staffPasswordLogin } from "@/lib/services/auth";

export const POST = open(async ({ req, meta }) => {
  const { identifier, password } = await readJson(req, staffLoginSchema);
  return staffPasswordLogin(identifier, password, meta);
});
