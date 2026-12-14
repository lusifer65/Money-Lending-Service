import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { prisma } from "./db";
import { randomToken, sha256 } from "./crypto";
import { env } from "./env";
import type { Role } from "./constants";
import type { Actor, SessionUser } from "./auth-types";

export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-lm_session" : "lm_session";

export async function requestMeta() {
  const h = await headers();
  // Behind a trusted reverse proxy, the first X-Forwarded-For entry is the client.
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return { ip, ua: h.get("user-agent") };
}

export async function createSession(userId: string) {
  const token = randomToken(32);
  const { ip, ua } = await requestMeta();
  const expiresAt = new Date(Date.now() + env().sessionTtlMin * 60_000);
  await prisma.session.create({
    data: { tokenHash: sha256(token), userId, expiresAt, ip, userAgent: ua?.slice(0, 300) },
  });
  await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env().isProd,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

/** Resolves the signed-in user, enforcing absolute and idle expiry. Cached per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { select: { id: true, role: true, name: true, mobile: true, customerId: true, status: true } } },
  });
  if (!session) return null;
  const now = Date.now();
  const idleLimit = session.lastSeenAt.getTime() + env().sessionIdleMin * 60_000;
  if (session.expiresAt.getTime() < now || idleLimit < now || session.user.status !== "ACTIVE") {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (now - session.lastSeenAt.getTime() > 60_000) {
    await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }
  const { status: _s, ...user } = session.user;
  return { ...user, role: user.role as Role };
});

export async function getActor(): Promise<Actor | null> {
  const user = await getSessionUser();
  if (!user) return null;
  return { user, ...(await requestMeta()) };
}

export const homeFor = (role: Role) => (role === "ADMIN" ? "/admin" : role === "COLLECTOR" ? "/collector" : "/customer");
