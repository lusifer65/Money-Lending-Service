// Pure checks for a Google ID token's claims (no I/O), kept separate so they can be unit-tested.
// The token itself comes straight from Google's token endpoint over TLS using our client secret,
// which Google documents as sufficient proof of origin; we still check every claim that matters.

export interface GoogleIdentity { sub: string; email: string | null; emailVerified: boolean }

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export function checkIdTokenClaims(
  c: Record<string, unknown> | null,
  expected: { clientId: string; nonce: string; nowSec: number },
): GoogleIdentity | null {
  if (!c) return null;
  const iss = c.iss;
  if (iss !== "https://accounts.google.com" && iss !== "accounts.google.com") return null;
  const aud = c.aud;
  const audOk = aud === expected.clientId || (Array.isArray(aud) && aud.includes(expected.clientId) && c.azp === expected.clientId);
  if (!audOk) return null;
  if (typeof c.exp !== "number" || c.exp < expected.nowSec - 60) return null; // expired (60 s clock skew)
  if (typeof c.iat === "number" && c.iat > expected.nowSec + 300) return null; // issued in the future
  if (c.nonce !== expected.nonce) return null; // replay protection
  if (typeof c.sub !== "string" || !c.sub || c.sub.length > 255) return null;
  return {
    sub: c.sub,
    email: typeof c.email === "string" ? c.email.slice(0, 254) : null,
    emailVerified: c.email_verified === true || c.email_verified === "true",
  };
}
