import { authed, readForm } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { documentUploadSchema } from "@/lib/validation";
import { listDocuments, uploadKycDocument } from "@/lib/services/documents";

export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ req, actor }) => {
  const sp = req.nextUrl.searchParams;
  return { documents: await listDocuments(actor.user, { customerId: sp.get("customerId") ?? undefined, loanId: sp.get("loanId") ?? undefined }) };
});

export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, actor }) => {
  const { fields, files } = await readForm(req);
  const input = documentUploadSchema.parse(fields);
  if (!files.file) throw badRequest("Choose a file / फ़ाइल चुनें");
  return uploadKycDocument(actor, input, files.file);
});
