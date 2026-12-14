import "server-only";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { hmac, randomToken, safeEqual } from "./crypto";
import { checkIdTokenClaims, decodeJwtPayload, type GoogleIdentity } from "./google-claims";

// "Sign in with Google" for customers (OpenID Connect authorization-code flow with PKCE, state and nonce).
// Google is only a sign-in shortcut: an account is found by the Google "sub" id that the customer
// linked while already signed in, never by email.

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const FLOW_TTL_SEC = 10 * 60;
const COOKIE = process.env.NODE_ENV === "production" ? "__Host-lm_google" : "lm_google";

export type GoogleMode = "login" | "link";
interface Flow { state: string; nonce: string; verifier: string; mode: GoogleMode; uid?: string; exp: number }

function config() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const appUrl = (process.env.APP_URL || "").replace(/\/+$/, "");
  if (!clientId || !clientSecret || !appUrl) return null;
  return { clientId, clientSecret, appUrl, redirectUri: `${appUrl}/api/auth/google/callback` };
}

export const googleEnabled = () => config() !== null;
/** Absolute URL for redirects after the flow (APP_URL when set). */
export const appUrl = (path: string, fallbackBase: string) => new URL(path, config()?.appUrl || fallbackBase);

const sign = (payload: string) => hmac(`google-flow:${payload}`);

/** Starts the flow: remembers state/nonce/PKCE verifier in a signed, short-lived httpOnly cookie. */
export async function startGoogleFlow(mode: GoogleMode, uid?: string): Promise<string> {
  const cfg = config();
  if (!cfg) throw new Error("Google sign-in is not configured");
  const flow: Flow = { state: randomToken(24), nonce: randomToken(24), verifier: randomToken(48), mode, uid, exp: Math.floor(Date.now() / 1000) + FLOW_TTL_SEC };
  const payload = Buffer.from(JSON.stringify(flow)).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: FLOW_TTL_SEC,
  });
  const challenge = createHash("sha256").update(flow.verifier).digest("base64url");
  const params = new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: cfg.redirectUri, response_type: "code", scope: "openid email",
    state: flow.state, nonce: flow.nonce, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account",
  });
  return `${AUTH_URL}?${params}`;
}

/** Validates the callback against the cookie (one use), exchanges the code and checks the ID token. */
export async function finishGoogleFlow(state: string | null, code: string | null): Promise<{ mode: GoogleMode; uid?: string; identity: GoogleIdentity } | null> {
  const cfg = config();
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  jar.delete(COOKIE); // single use, whatever happens next
  if (!cfg || !raw || !state || !code) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig || !safeEqual(sign(payload), sig)) return null;
  let flow: Flow;
  try { flow = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  const now = Math.floor(Date.now() / 1000);
  if (flow.exp < now || !safeEqual(flow.state, state)) return null;

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirectUri,
      grant_type: "authorization_code", code_verifier: flow.verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) return null;
  const body = (await res.json().catch(() => null)) as { id_token?: string } | null;
  if (!body?.id_token) return null;
  const identity = checkIdTokenClaims(decodeJwtPayload(body.id_token), { clientId: cfg.clientId, nonce: flow.nonce, nowSec: now });
  return identity ? { mode: flow.mode, uid: flow.uid, identity } : null;
}
