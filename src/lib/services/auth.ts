import "server-only";
import bcrypt from "bcryptjs";
import { prisma } from "../db";
import { audit } from "../audit";
import { ApiError } from "../errors";
import { verifySetupCode } from "../setup-code";
import { rateLimit } from "../rate-limit";
import { createSession, homeFor } from "../session";
import type { Role } from "../constants";
import type { Actor } from "../auth-types";

const LOCK_AFTER = 5;
const LOCK_MINUTES = 15;
// Compared when the account doesn't exist so response time doesn't reveal valid users.
const DUMMY_HASH = "$2b$12$1gPdSwIZ2uTz8XrdwhS2WuUCws8LFHcP1QutQZOFk8KQCSUbT7XLG";

type Meta = { ip: string | null; ua: string | null };
const sysActor = (meta: Meta, user?: { id: string; role: string; name: string; mobile: string; customerId: string | null }) =>
  user ? { user: { ...user, role: user.role as Role }, ...meta } : null;

export async function staffPasswordLogin(identifier: string, password: string, meta: Meta) {
  await rateLimit(`login:ip:${meta.ip ?? "?"}`, 30, 15 * 60);
  await rateLimit(`login:id:${identifier}`, 10, 15 * 60);
  const user = await prisma.user.findFirst({
    where: { role: { in: ["ADMIN", "COLLECTOR"] }, OR: [{ mobile: identifier }, { email: identifier }] },
  });
  const generic = new ApiError(401, "Wrong mobile/email or password / गलत विवरण");
  if (!user || !user.passwordHash) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new ApiError(423, "Account temporarily locked. Try later / खाता अस्थायी रूप से बंद");
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok || user.status !== "ACTIVE") {
    if (!ok) {
      const failed = user.failedLogins + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: failed, lockedUntil: failed >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
      });
    }
    await audit(sysActor(meta, user), { action: "LOGIN_FAILED", entityType: "User", entityId: user.id, newValues: { reason: ok ? "disabled" : "bad_password" } });
    throw generic;
  }
  await createSession(user.id);
  await audit(sysActor(meta, user), { action: "LOGIN", entityType: "User", entityId: user.id, newValues: { method: "PASSWORD" } });
  return { redirect: homeFor(user.role as Role) };
}

/** Customer login: registered mobile + the password they set themselves. */
export async function customerPasswordLogin(mobile: string, password: string, meta: Meta) {
  await rateLimit(`custlogin:ip:${meta.ip ?? "?"}`, 30, 15 * 60);
  await rateLimit(`custlogin:mobile:${mobile}`, 10, 15 * 60);
  const user = await prisma.user.findFirst({ where: { mobile, role: "CUSTOMER" } });
  // Same message whether the number is unknown, has no password yet, or the password is wrong (no enumeration).
  const generic = new ApiError(401, "Wrong mobile number or password / गलत मोबाइल नंबर या पासवर्ड");
  if (!user || !user.passwordHash) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw generic;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new ApiError(423, "Too many wrong passwords. Try after 15 minutes or ask your collector for a setup code / बाद में प्रयास करें");
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok || user.status !== "ACTIVE") {
    if (!ok) {
      const failed = user.failedLogins + 1;
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: failed, lockedUntil: failed >= LOCK_AFTER ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
      });
    }
    await audit(sysActor(meta, user), { action: "LOGIN_FAILED", entityType: "User", entityId: user.id, newValues: { reason: ok ? "disabled" : "bad_password" } });
    throw generic;
  }
  await createSession(user.id);
  await audit(sysActor(meta, user), { action: "LOGIN", entityType: "User", entityId: user.id, newValues: { method: "PASSWORD" } });
  return { redirect: homeFor("CUSTOMER") };
}

const containsMobile = (mobile: string, password: string) => password.includes(mobile) || password.includes(mobile.slice(-6));

/** First login or forgotten password: a one-time setup code from staff lets the customer choose a new password. */
export async function setupCustomerPassword(mobile: string, code: string, password: string, meta: Meta) {
  await rateLimit(`pwsetup:ip:${meta.ip ?? "?"}`, 20, 15 * 60);
  await rateLimit(`pwsetup:mobile:${mobile}`, 10, 15 * 60);
  if (containsMobile(mobile, password)) throw new ApiError(400, "Password cannot contain your mobile number / पासवर्ड में मोबाइल नंबर न हो");
  const userId = await verifySetupCode(mobile, code);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.role !== "CUSTOMER" || user.status !== "ACTIVE") throw new ApiError(401, "Account disabled / खाता बंद है");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 12), failedLogins: 0, lockedUntil: null } });
    await tx.session.deleteMany({ where: { userId: user.id } }); // a reset signs out every other device
    await audit(sysActor(meta, user), { action: "PASSWORD_SET", entityType: "User", entityId: user.id, newValues: { via: "SETUP_CODE" } }, tx);
  });
  await createSession(user.id);
  await audit(sysActor(meta, user), { action: "LOGIN", entityType: "User", entityId: user.id, newValues: { method: "SETUP_CODE" } });
  return { redirect: homeFor("CUSTOMER") };
}

/** Signed-in customer changes their password (needs the current one). Other devices are signed out. */
export async function changeCustomerPassword(actor: Actor, current: string, password: string) {
  if (actor.user.role !== "CUSTOMER") throw new ApiError(403, "Not allowed / अनुमति नहीं है");
  await rateLimit(`pwchange:${actor.user.id}`, 10, 15 * 60);
  const user = await prisma.user.findUnique({ where: { id: actor.user.id } });
  if (!user?.passwordHash || !(await bcrypt.compare(current, user.passwordHash))) throw new ApiError(400, "Current password is wrong / मौजूदा पासवर्ड गलत है");
  if (containsMobile(user.mobile, password)) throw new ApiError(400, "Password cannot contain your mobile number / पासवर्ड में मोबाइल नंबर न हो");
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 12) } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await audit(actor, { action: "PASSWORD_SET", entityType: "User", entityId: user.id, newValues: { via: "CHANGE" } }, tx);
  });
  await createSession(user.id); // keep this device signed in
  return { ok: true };
}

/** Google sign-in: only an account the customer linked themselves (matched by Google's stable id). */
export async function googleLogin(sub: string, meta: Meta): Promise<boolean> {
  await rateLimit(`google:ip:${meta.ip ?? "?"}`, 30, 15 * 60);
  const user = await prisma.user.findUnique({ where: { googleSub: sub } });
  if (!user || user.role !== "CUSTOMER" || user.status !== "ACTIVE") return false;
  await createSession(user.id);
  await audit(sysActor(meta, user), { action: "LOGIN", entityType: "User", entityId: user.id, newValues: { method: "GOOGLE" } });
  return true;
}

export async function linkGoogle(actor: Actor, sub: string, email: string | null): Promise<"linked" | "taken"> {
  if (actor.user.role !== "CUSTOMER") throw new ApiError(403, "Not allowed / अनुमति नहीं है");
  const other = await prisma.user.findUnique({ where: { googleSub: sub }, select: { id: true } });
  if (other && other.id !== actor.user.id) return "taken";
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: actor.user.id }, data: { googleSub: sub, googleEmail: email } });
    await audit(actor, { action: "GOOGLE_LINKED", entityType: "User", entityId: actor.user.id, newValues: { googleEmail: email } }, tx);
  });
  return "linked";
}

export async function unlinkGoogle(actor: Actor) {
  if (actor.user.role !== "CUSTOMER") throw new ApiError(403, "Not allowed / अनुमति नहीं है");
  await prisma.$transaction(async (tx) => {
    const u = await tx.user.findUnique({ where: { id: actor.user.id }, select: { googleEmail: true } });
    await tx.user.update({ where: { id: actor.user.id }, data: { googleSub: null, googleEmail: null } });
    await audit(actor, { action: "GOOGLE_UNLINKED", entityType: "User", entityId: actor.user.id, oldValues: { googleEmail: u?.googleEmail ?? null } }, tx);
  });
  return { ok: true };
}

/** What a signed-in customer sees about their own login methods. */
export async function myLoginInfo(actorUserId: string) {
  const u = await prisma.user.findUnique({ where: { id: actorUserId }, select: { googleSub: true, googleEmail: true } });
  return { googleLinked: !!u?.googleSub, googleEmail: u?.googleEmail ?? null };
}
