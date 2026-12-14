import "server-only";
import { z } from "zod";
import { prisma } from "../db";
import { audit } from "../audit";
import { loanScope } from "../access";
import { badRequest, forbidden, notFound } from "../errors";
import { istDateKey, istDayEnd, istDayStart } from "../money";
import { REPAYABLE_STATUSES, type LoanStatus } from "../constants";
import { dayBook, type DayRow } from "../daybook";
import { missedCollectionSchema } from "../validation";
import { ledgerFor } from "./loans";
import type { Actor, SessionUser } from "../auth-types";

/**
 * Running loans (Disbursed / Active / Overdue) in the user's scope, each with paid and remaining
 * totals and today's position (expected, received, noted as not received).
 */
export async function runningLoans(user: SessionUser) {
  const todayKey = istDateKey();
  const loans = await prisma.loan.findMany({
    where: { AND: [loanScope(user), { status: { in: REPAYABLE_STATUSES } }] },
    select: {
      id: true, loanNo: true, status: true, totalPayablePaise: true, instalmentPaise: true,
      customer: { select: { id: true, name: true, customerNo: true } },
      collector: { select: { id: true, name: true } },
      instalments: { select: { seq: true, dueDate: true, amountPaise: true } },
      payments: { select: { amountPaise: true, paidOn: true, status: true } },
      missedCollections: { select: { day: true, reason: true, note: true } },
    },
    orderBy: { customer: { name: "asc" } },
  });
  const todayStart = istDayStart(todayKey).getTime();
  const todayEnd = istDayEnd(todayKey).getTime();

  return loans.map((l) => {
    const ledger = ledgerFor(l);
    const confirmed = l.payments.filter((p) => p.status === "CONFIRMED");
    const days = dayBook(l.totalPayablePaise ?? 0, l.instalments, confirmed, l.missedCollections, todayKey);
    const byKey = new Map(days.map((d) => [d.key, d]));
    const today: DayRow = byKey.get(todayKey) ?? {
      key: todayKey, duePaise: 0, expectedPaise: 0, receivedPaise: 0, pendingPaise: ledger.arrearsPaise,
      balancePaise: ledger.outstandingPaise, missed: null, state: "NO_DUE",
    };
    const proofWaitingPaise = l.payments
      .filter((p) => p.status === "PENDING" && p.paidOn.getTime() >= todayStart && p.paidOn.getTime() < todayEnd)
      .reduce((s, p) => s + p.amountPaise, 0);
    return {
      id: l.id, loanNo: l.loanNo, status: l.status, instalmentPaise: l.instalmentPaise,
      customer: l.customer, collector: l.collector,
      totalPaise: ledger.totalPayablePaise, paidPaise: ledger.paidPaise, outstandingPaise: ledger.outstandingPaise,
      arrearsPaise: ledger.arrearsPaise, overduePaise: ledger.overduePaise, daysOverdue: ledger.daysOverdue,
      today, proofWaitingPaise,
    };
  });
}

export type RunningLoan = Awaited<ReturnType<typeof runningLoans>>[number];

/** Day-by-day rows for one loan (already scope-checked by the caller via getLoanDetail). */
export async function loanDayBook(user: SessionUser, loanId: string) {
  const loan = await prisma.loan.findFirst({
    where: { AND: [{ id: loanId }, loanScope(user)] },
    select: {
      totalPayablePaise: true,
      instalments: { select: { dueDate: true, amountPaise: true } },
      payments: { where: { status: "CONFIRMED" }, select: { amountPaise: true, paidOn: true } },
      missedCollections: { select: { day: true, reason: true, note: true } },
    },
  });
  if (!loan) throw notFound();
  // Reasons/notes are staff notes: customers see only paid / not paid per day.
  const missed = user.role === "CUSTOMER" ? [] : loan.missedCollections;
  return dayBook(loan.totalPayablePaise ?? 0, loan.instalments, loan.payments, missed);
}

async function repayableInScope(user: SessionUser, loanId: string) {
  if (user.role === "CUSTOMER") throw forbidden();
  const loan = await prisma.loan.findFirst({ where: { AND: [{ id: loanId }, loanScope(user)] }, select: { id: true, status: true, disbursedAt: true } });
  if (!loan) throw notFound();
  if (!REPAYABLE_STATUSES.includes(loan.status as LoanStatus)) throw badRequest("This loan is not running / यह लोन चालू नहीं है");
  return loan;
}

/** Which day a note is for: today for everyone; an earlier day only for admins, never before disbursement. */
function noteDay(user: SessionUser, requested: string | undefined, disbursedAt: Date | null) {
  const today = istDateKey();
  const key = requested ?? today;
  if (key > today) throw badRequest("Date cannot be in the future / भविष्य की तारीख नहीं");
  if (key !== today && user.role !== "ADMIN") throw forbidden("Only admin can update earlier days / पिछले दिन केवल एडमिन बदल सकते हैं");
  if (disbursedAt && key < istDateKey(disbursedAt)) throw badRequest("Date is before disbursement / तारीख वितरण से पहले है");
  return key;
}

/** Staff note: no money came in on a day, with a neutral reason. Collectors: today only; admin: any day since disbursement. */
export async function markNotReceived(actor: Actor, loanId: string, input: z.infer<typeof missedCollectionSchema>) {
  const loan = await repayableInScope(actor.user, loanId);
  const key = noteDay(actor.user, input.day, loan.disbursedAt);
  const day = istDayStart(key);
  const paidToday = await prisma.payment.count({
    where: { loanId, status: { in: ["CONFIRMED", "PENDING"] }, paidOn: { gte: day, lt: istDayEnd(key) } },
  });
  if (paidToday) throw badRequest("A payment is already recorded for this day / इस दिन का भुगतान पहले से दर्ज है");
  return prisma.$transaction(async (tx) => {
    const prev = await tx.missedCollection.findUnique({ where: { loanId_day: { loanId, day } } });
    const row = await tx.missedCollection.upsert({
      where: { loanId_day: { loanId, day } },
      create: { loanId, day, reason: input.reason, note: input.note, recordedById: actor.user.id },
      update: { reason: input.reason, note: input.note ?? null, recordedById: actor.user.id },
    });
    await audit(actor, {
      action: "COLLECTION_NOT_RECEIVED", entityType: "Loan", entityId: loanId,
      oldValues: prev ? { day: key, reason: prev.reason, note: prev.note } : null,
      newValues: { day: key, reason: input.reason, note: input.note ?? null },
    }, tx);
    return { id: row.id };
  });
}

/** Undo a "not received" note (e.g. tapped by mistake). Same day rules as above. */
export async function clearNotReceived(actor: Actor, loanId: string, dayKey?: string) {
  const loan = await repayableInScope(actor.user, loanId);
  const key = noteDay(actor.user, dayKey, loan.disbursedAt);
  const day = istDayStart(key);
  return prisma.$transaction(async (tx) => {
    const prev = await tx.missedCollection.findUnique({ where: { loanId_day: { loanId, day } } });
    if (!prev) return { ok: true };
    await tx.missedCollection.delete({ where: { id: prev.id } });
    await audit(actor, {
      action: "COLLECTION_NOT_RECEIVED_UNDO", entityType: "Loan", entityId: loanId,
      oldValues: { day: key, reason: prev.reason, note: prev.note },
    }, tx);
    return { ok: true };
  });
}
