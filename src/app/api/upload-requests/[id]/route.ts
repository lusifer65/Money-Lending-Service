import { authed } from "@/lib/api";
import { cancelUploadRequest } from "@/lib/services/upload-requests";

export const DELETE = authed(["ADMIN", "COLLECTOR"], async ({ actor, params }) => {
  await cancelUploadRequest(actor, params.id);
  return { ok: true };
});
