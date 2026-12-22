import { authed, readForm } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { addLoanAttachment } from "@/lib/services/loans";
import { MAX_MEDIA_BYTES } from "@/lib/storage";

// Staff add a photo / PDF / video / audio file to a loan (multipart: file).
export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, actor, params }) => {
  await rateLimit(`loanatt:${actor.user.id}`, 60, 60 * 60);
  const { files } = await readForm(req, { maxBytes: MAX_MEDIA_BYTES + 1024 * 1024 });
  return addLoanAttachment(actor, params.id, files.file);
});
