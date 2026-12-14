import "server-only";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { audit } from "../audit";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { istDateKey, istDayEnd, istDayStart } from "../money";
import { handoverSchema } from "../validation";
import type { Actor, SessionUser } from "../auth-types";

type Db = Prisma.TransactionClient | typeof prisma;

// Cash a collector is holding = cash repayments they recorded − cash they handed over to the company.
// UPI / bank repayments go straight into a company account, so they are never "in hand".
const cashCollectedWhere = (collectorId?: string): Prisma.PaymentWhereInput => ({
  status: "CONFIRMED", method: "CASH", source: "COLLECTOR", ...(collectorId ? { collectedById: collectorId } : {}),
});

async function cashFor(collectorId: string, db: Db) {
  const [got, given] = await Promise.all([
    db.payment.aggregate({ where: cashCollectedWhere(collectorId), _sum: { amountPaise: true } }),
    db.cashHandover.aggregate({ where: { collectorId }, _sum: { amountPaise: true } }),
  ]);
  const collected = got._sum.amountPaise ?? 0;
  const handedOver = given._sum.amountPaise ?? 0;
  return { collectedPaise: collected, handedOverPaise: handedOver, inHandPaise: Math.max(0, collected - handedOver) };
}

/** Admin: every collector's cash position (all time), today's cash, and their last handover. */
export async function collectorCashSummary() {
  const today = istDateKey();
  const [collectors, collected, todays, handed, last] = await Promise.all([
    prisma.user.findMany({ where: { role: "COLLECTOR" }, select: { id: true, name: true, mobile: true, status: true }, orderBy: { name: "asc" } }),
    prisma.payment.groupBy({ by: ["collectedById"], where: cashCollectedWhere(), _sum: { amountPaise: true } }),
    prisma.payment.groupBy({ by: ["collectedById"], where: { ...cashCollectedWhere(), paidOn: { gte: istDayStart(today), lt: istDayEnd(today) } }, _sum: { amountPaise: true } }),
    prisma.cashHandover.groupBy({ by: ["collectorId"], _sum: { amountPaise: true } }),
    prisma.cashHandover.findMany({ orderBy: { createdAt: "desc" }, distinct: ["collectorId"], select: { collectorId: true, amountPaise: true, receivedOn: true } }),
  ]);
  const sum = <K extends string>(rows: ({ [k in K]: string | null } & { _sum: { amountPaise: number | null } })[], key: K, id: string) =>
    rows.find((r) => r[key] === id)?._sum.amountPaise ?? 0;
  const rows = collectors.map((c) => {
    const collectedPaise = sum(collected, "collectedById", c.id);
    const handedOverPaise = sum(handed, "collectorId", c.id);
    return {
      ...c, collectedPaise, handedOverPaise,
      inHandPaise: Math.max(0, collectedPaise - handedOverPaise),
      cashTodayPaise: sum(todays, "collectedById", c.id),
      last: last.find((h) => h.collectorId === c.id) ?? null,
    };
  });
  return { rows, totalInHandPaise: rows.reduce((s, r) => s + r.inHandPaise, 0) };
}

/** Recent handovers; collectors see only their own. */
export async function listHandovers(user: SessionUser, take = 50) {
  if (user.role === "CUSTOMER") throw forbidden();
  return prisma.cashHandover.findMany({
    where: user.role === "COLLECTOR" ? { collectorId: user.id } : {},
    orderBy: [{ receivedOn: "desc" }, { createdAt: "desc" }],
    take,
    select: { id: true, amountPaise: true, receivedOn: true, method: true, referenceNo: true, note: true, createdAt: true, collector: { select: { id: true, name: true } } },
  });
}

/** Collector's own cash position (for their home screen). */
export async function myCash(user: SessionUser) {
  if (user.role !== "COLLECTOR") throw forbidden();
  return cashFor(user.id, prisma);
}

/**
 * Admin marks cash received from a collector. Cannot exceed what the collector holds; the collector row
 * is locked so two admins cannot both receive the same cash. Audited; no edits (record a correction instead).
 */
export async function recordHandover(actor: Actor, input: z.infer<typeof handoverSchema>) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const prev = await prisma.cashHandover.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (prev) {
    if (prev.collectorId !== input.collectorId) throw conflict("Duplicate request");
    return { id: prev.id, replayed: true };
  }
  if (input.receivedOn > istDateKey()) throw badRequest("Date cannot be in the future / भविष्य की तारीख नहीं");
  if (input.method !== "CASH" && !input.referenceNo) throw badRequest("Add the UPI / bank reference / UPI या बैंक संदर्भ लिखें");
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string; role: string }[]>`SELECT "id", "role" FROM "User" WHERE "id" = ${input.collectorId} FOR UPDATE`;
    if (!locked[0] || locked[0].role !== "COLLECTOR") throw notFound("Collector not found / कलेक्टर नहीं मिला");
    const { inHandPaise } = await cashFor(input.collectorId, tx);
    if (input.amount > inHandPaise) {
      throw badRequest(`Amount is more than the cash this collector holds (₹${(inHandPaise / 100).toFixed(2)}) / राशि कलेक्टर के पास नकद से अधिक है`);
    }
    const h = await tx.cashHandover.create({
      data: {
        collectorId: input.collectorId, amountPaise: input.amount, receivedOn: istDayStart(input.receivedOn), method: input.method,
        referenceNo: input.referenceNo, note: input.note, receivedById: actor.user.id, idempotencyKey: input.idempotencyKey,
      },
    });
    await audit(actor, {
      action: "CASH_HANDOVER_RECEIVED", entityType: "CashHandover", entityId: h.id,
      newValues: { collectorId: input.collectorId, amountPaise: input.amount, receivedOn: input.receivedOn, method: input.method, referenceNo: input.referenceNo, note: input.note, inHandBeforePaise: inHandPaise },
    }, tx);
    return { id: h.id };
  });
}
