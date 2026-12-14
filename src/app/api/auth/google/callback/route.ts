import { NextResponse } from "next/server";
import { open } from "@/lib/api";
import { getActor } from "@/lib/session";
import { appUrl, finishGoogleFlow } from "@/lib/google";
import { googleLogin, linkGoogle } from "@/lib/services/auth";

// Google redirects here. Everything ends in a redirect back into the app with a short reason code.
export const GET = open(async ({ req, meta }) => {
  const sp = req.nextUrl.searchParams;
  const to = (path: string) => NextResponse.redirect(appUrl(path, req.url));
  if (sp.get("error")) {
    await finishGoogleFlow(null, null); // clears the flow cookie
    return to("/login?reason=google_failed");
  }
  const result = await finishGoogleFlow(sp.get("state"), sp.get("code"));
  if (!result) return to("/login?reason=google_failed");

  if (result.mode === "link") {
    const actor = await getActor();
    if (actor?.user.role !== "CUSTOMER" || actor.user.id !== result.uid) return to("/login?reason=google_failed");
    const outcome = await linkGoogle(actor, result.identity.sub, result.identity.email);
    return to(`/customer?google=${outcome}#security`);
  }
  return (await googleLogin(result.identity.sub, meta)) ? to("/customer") : to("/login?reason=google_not_linked");
});
