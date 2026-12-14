import "server-only";
import { prisma } from "./db";
import { ApiError } from "./errors";

/**
 * Fixed-window rate limiter stored in the database, so it holds across server instances.
 * Throws 429 when the limit is exceeded.
 */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const now = new Date();
  const row = await prisma.rateLimit.findUnique({ where: { key } });
  if (!row || row.resetAt <= now) {
    await prisma.rateLimit.upsert({
      where: { key },
      create: { key, count: 1, resetAt: new Date(now.getTime() + windowSec * 1000) },
      update: { count: 1, resetAt: new Date(now.getTime() + windowSec * 1000) },
    });
    return;
  }
  if (row.count >= limit) {
    const wait = Math.ceil((row.resetAt.getTime() - now.getTime()) / 60000);
    throw new ApiError(429, `Too many attempts. Try again in ${wait} min / बहुत अधिक प्रयास, ${wait} मिनट बाद कोशिश करें`);
  }
  await prisma.rateLimit.update({ where: { key }, data: { count: { increment: 1 } } });
}
