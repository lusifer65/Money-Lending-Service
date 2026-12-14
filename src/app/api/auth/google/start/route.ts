import { NextResponse } from "next/server";
import { open } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { getActor } from "@/lib/session";
import { appUrl, googleEnabled, startGoogleFlow } from "@/lib/google";

// GET /api/auth/google/start?mode=login  — "Continue with Google" on the login page
// GET /api/auth/google/start?mode=link   — signed-in customer connects their Google account
export const GET = open(async ({ req, meta }) => {
  await rateLimit(`google:start:${meta.ip ?? "?"}`, 30, 15 * 60);
  const mode = req.nextUrl.searchParams.get("mode") === "link" ? "link" : "login";
  if (!googleEnabled()) return NextResponse.redirect(appUrl(mode === "link" ? "/customer?google=unavailable#security" : "/login?reason=google_unavailable", req.url));
  let uid: string | undefined;
  if (mode === "link") {
    const actor = await getActor();
    if (actor?.user.role !== "CUSTOMER") return NextResponse.redirect(appUrl("/login", req.url));
    uid = actor.user.id;
  }
  return NextResponse.redirect(await startGoogleFlow(mode, uid));
});
