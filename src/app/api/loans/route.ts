import { authed, readJson } from "@/lib/api";
import { loanApplicationSchema } from "@/lib/validation";
import { createApplication, listLoans } from "@/lib/services/loans";

export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ req, actor }) => ({
  loans: await listLoans(actor.user, req.nextUrl.searchParams.get("status") ?? undefined),
}));

export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, actor }) =>
  createApplication(actor, await readJson(req, loanApplicationSchema)),
);
