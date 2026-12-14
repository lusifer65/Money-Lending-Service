import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ApiError } from "./errors";
import { getActor, homeFor, SESSION_COOKIE } from "./session";
import { loginUrl } from "./redirects";
import type { Role } from "./constants";
import type { Actor } from "./auth-types";

/** For server-rendered pages: require a signed-in user with one of the given roles. */
export async function requirePageActor(roles: Role[]): Promise<Actor> {
  const actor = await getActor();
  if (!actor) {
    // Remember where the user was going; say "session expired" if they had a (now invalid) session.
    const [h, jar] = await Promise.all([headers(), cookies()]);
    redirect(loginUrl(h.get("x-path"), jar.has(SESSION_COOKIE) ? "expired" : undefined));
  }
  if (!roles.includes(actor.user.role)) redirect(homeFor(actor.user.role));
  return actor;
}

/** Turns service-layer 403/404 errors into the Next.js not-found page (no data leak). */
export async function pageData<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) notFound();
    throw e;
  }
}
