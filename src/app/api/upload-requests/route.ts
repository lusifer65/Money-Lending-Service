import { authed, readJson } from "@/lib/api";
import { uploadRequestSchema } from "@/lib/validation";
import { createUploadRequest, listUploadRequests } from "@/lib/services/upload-requests";

// Staff: ?customerId=… lists that customer's requests. Customer: own open requests.
export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ req, actor }) => ({
  requests: await listUploadRequests(actor.user, req.nextUrl.searchParams.get("customerId") ?? undefined),
}));

// Staff ask the customer to upload a document or a payment proof.
export const POST = authed(["ADMIN", "COLLECTOR"], async ({ req, actor }) => createUploadRequest(actor, await readJson(req, uploadRequestSchema)));
