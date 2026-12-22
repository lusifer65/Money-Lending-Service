import { authed, readForm, readJson } from "@/lib/api";
import { loanApplicationSchema } from "@/lib/validation";
import { createApplication, listLoans, MAX_LOAN_ATTACHMENTS } from "@/lib/services/loans";
import { MAX_MEDIA_BYTES } from "@/lib/storage";

export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ req, actor }) => ({
  loans: await listLoans(actor.user, req.nextUrl.searchParams.get("status") ?? undefined),
}));

// JSON, or multipart with up to 3 `attachment` files (photo / PDF / video / audio) saved in the same transaction.
export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, actor }) => {
  if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const { fields, fileLists } = await readForm(req, { maxBytes: MAX_LOAN_ATTACHMENTS * MAX_MEDIA_BYTES + 1024 * 1024 });
    return createApplication(actor, loanApplicationSchema.parse(fields), fileLists.attachment ?? []);
  }
  return createApplication(actor, await readJson(req, loanApplicationSchema));
});
