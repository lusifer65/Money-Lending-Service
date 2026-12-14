import { authed } from "@/lib/api";
import { openDocument } from "@/lib/services/documents";

// Serves a decrypted document only with a valid, unexpired signature bound to the
// signed-in user AND after re-checking ownership and document-type policy.
export const GET = authed(["ADMIN", "COLLECTOR", "CUSTOMER"], async ({ req, params, actor }) => {
  const sp = req.nextUrl.searchParams;
  const { bytes, mimeType } = await openDocument(actor, params.id, sp.get("exp"), sp.get("sig"));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mimeType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(mimeType.startsWith("image/")
        ? { "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" }
        : {}),
    },
  });
});
