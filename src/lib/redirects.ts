// Safe "return to" handling for login redirects (shared by server and client; no I/O).

const MAX_NEXT = 512;

/**
 * Returns `next` only if it is a same-origin path inside the signed-in role's area
 * (e.g. "/collector/loans/abc" for a collector), otherwise null. Prevents open redirects
 * and sends users to pages they can actually open.
 */
export function safeNext(next: string | null | undefined, home: string): string | null {
  if (!next || next.length > MAX_NEXT) return null;
  if (!next.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u001f]/.test(next)) return null;
  const ok = next === home || next.startsWith(`${home}/`) || next.startsWith(`${home}?`);
  return ok ? next : null;
}

/** Login URL that brings the user back to `path` afterwards. */
export function loginUrl(path?: string | null, reason?: "expired" | "logged_out"): string {
  const q = new URLSearchParams();
  if (path && path.startsWith("/") && !path.startsWith("/login") && path.length <= MAX_NEXT) q.set("next", path);
  if (reason) q.set("reason", reason);
  const s = q.toString();
  return s ? `/login?${s}` : "/login";
}
