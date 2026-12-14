import "server-only";
import { prisma } from "./db";
import { hmac, randomCode, safeEqual } from "./crypto";
import { ApiError } from "./errors";

// One-time setup codes let a customer create (or reset) their own login password.
// Staff generate a code and hand it to the customer in person; only an HMAC is stored,
// it expires, allows a few attempts, and works once.

const PURPOSE = "CUSTOMER_LOGIN_SETUP";
export const SETUP_CODE_TTL_HOURS = 72;
const MAX_ATTEMPTS = 5;

/** Accepts "abcd-efgh", "ABCD EFGH" etc. */
export const normaliseSetupCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
const codeHash = (challengeId: string, code: string) => hmac(`setup:${challengeId}:${normaliseSetupCode(code)}`);

export async function issueSetupCode(user: { id: string; mobile: string }) {
  // Any earlier unused code for this customer stops working.
  await prisma.otpChallenge.updateMany({ where: { userId: user.id, purpose: PURPOSE, consumedAt: null }, data: { consumedAt: new Date() } });
  const code = randomCode(8);
  const expiresAt = new Date(Date.now() + SETUP_CODE_TTL_HOURS * 3600_000);
  const ch = await prisma.otpChallenge.create({ data: { mobile: user.mobile, purpose: PURPOSE, userId: user.id, codeHash: "pending", expiresAt } });
  await prisma.otpChallenge.update({ where: { id: ch.id }, data: { codeHash: codeHash(ch.id, code) } });
  return { code: `${code.slice(0, 4)}-${code.slice(4)}`, expiresAt };
}

/** Checks the newest active code for this mobile and consumes it. Returns the user id. */
export async function verifySetupCode(mobile: string, code: string): Promise<string> {
  const fail = new ApiError(400, "Wrong or expired setup code / सेटअप कोड गलत या समाप्त");
  const ch = await prisma.otpChallenge.findFirst({
    where: { mobile, purpose: PURPOSE, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!ch) throw fail;
  if (ch.attempts >= MAX_ATTEMPTS) throw new ApiError(429, "Too many wrong tries. Ask for a new setup code / नया सेटअप कोड मांगें");
  await prisma.otpChallenge.update({ where: { id: ch.id }, data: { attempts: { increment: 1 } } });
  if (!safeEqual(codeHash(ch.id, code), ch.codeHash)) throw fail;
  const consumed = await prisma.otpChallenge.updateMany({ where: { id: ch.id, consumedAt: null }, data: { consumedAt: new Date() } });
  if (consumed.count !== 1) throw fail; // lost a race with a parallel attempt
  return ch.userId;
}
