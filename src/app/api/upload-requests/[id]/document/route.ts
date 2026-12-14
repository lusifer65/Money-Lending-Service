import { authed, readForm } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { fulfilDocumentRequest } from "@/lib/services/upload-requests";

// Customer uploads the document staff asked for (multipart: file, bothSides).
export const POST = authed(["CUSTOMER"], async ({ req, actor, params }) => {
  await rateLimit(`docreq:${actor.user.id}`, 20, 60 * 60);
  const { fields, files } = await readForm(req);
  return fulfilDocumentRequest(actor, params.id, files.file, fields.bothSides === "true");
});
