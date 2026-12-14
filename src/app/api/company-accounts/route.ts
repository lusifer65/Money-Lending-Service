import { authed, readJson } from "@/lib/api";
import { companyAccountSchema } from "@/lib/validation";
import { createCompanyAccount, listCompanyAccounts } from "@/lib/services/admin";

export const GET = authed(["ADMIN", "COLLECTOR"], async ({ actor }) => ({ accounts: await listCompanyAccounts(actor.user.role !== "ADMIN") }));
export const POST = authed(["ADMIN"], async ({ req, actor }) => createCompanyAccount(actor, await readJson(req, companyAccountSchema)));
