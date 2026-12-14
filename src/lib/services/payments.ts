import "server-only";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { audit } from "../audit";
import { loanScope, paymentScope } from "../access";
import { randomCode } from "../crypto";
import { ApiError, badRequest, conflict, forbidden, notFound } from "../errors";
import { istDateKey, istDayStart } from "../money";
import { REPAYABLE_STATUSES, type LoanStatus } from "../constants";
import { customerProofSchema, paymentSchema } from "../validation";
import { saveDocument } from "./documents";
import { syncLoanStatus } from "./loans";
import type { Actor, SessionUser } from "../auth-types";

type Db = Prisma.TransactionClient;

const receiptNo = () => `RC${istDateKey().replace(/-/g, "")}${randomCode(5)}`;

async function repayableLoan(user: SessionUser, loanId: string) {
  const loan = await prisma.loan.findFirst({ where: { AND: [{ id: loanId }, loanScope(user)] } });
  if (!loan) throw notFound();
  if (!REPAYABLE_STATUSES.includes(loan.status as LoanStatus)) throw badRequest("Repayments can't be recorded on this loan / इस लोन पर भुगतान दर्ज नहीं हो सकता");
  return loan;
}

function checkDate(paidOn: string, disbursedAt: Date | null) {
  if (paidOn > istDateKey()) throw badRequest("Payment date cannot be in the future / भविष्य की तारीख नहीं");
  if (disbursedAt && paidOn < istDateKey(disbursedAt)) throw badRequest("Payment date is before disbursement");
}

/**
 * Row-locks the loan for the rest of the transaction. Every transaction that confirms money on a
 * loan takes this lock first, so balance checks run one at a time per loan: a second concurrent
 * payment waits, then sees the first one's committed amount (READ COMMITTED re-reads after the lock).
 * Also re-checks that the loan is still repayable (it may have closed while we waited).
 */
async function lockRepayableLoan(tx: Db, loanId: string) {
  const rows = await tx.$queryRaw<{ status: string; totalPayablePaise: number | null }[]>`
    SELECT "status", "totalPayablePaise" FROM "Loan" WHERE "id" = ${loanId} FOR UPDATE`;
  const loan = rows[0];
  if (!loan) throw notFound();
  if (!REPAYABLE_STATUSES.includes(loan.status as LoanStatus)) throw badRequest("Repayments can't be recorded on this loan / इस लोन पर भुगतान दर्ज नहीं हो सकता");
  return loan;
}

/** Call after inserting/confirming, while holding the loan lock: confirmed total must not exceed payable. */
async function assertNotOverpaid(tx: Db, loanId: string, totalPayable: number) {
  const agg = await tx.payment.aggregate({ where: { loanId, status: "CONFIRMED" }, _sum: { amountPaise: true } });
  if ((agg._sum.amountPaise ?? 0) > totalPayable) {
    throw badRequest("Amount exceeds outstanding balance / राशि बकाया से अधिक है");
  }
}

async function replay(idempotencyKey: string, loanId: string) {
  const prev = await prisma.payment.findUnique({ where: { idempotencyKey }, select: { id: true, receiptNo: true, loanId: true } });
  if (prev && prev.loanId !== loanId) throw conflict("Duplicate request");
  return prev;
}

/** Collector (assigned loans only) or admin records a repayment. */
export async function recordPayment(actor: Actor, input: z.infer<typeof paymentSchema>, proof?: File) {
  const { user } = actor;
  if (user.role === "CUSTOMER") throw forbidden();
  const prev = await replay(input.idempotencyKey, input.loanId);
  if (prev) return { id: prev.id, receiptNo: prev.receiptNo, replayed: true };

  const loan = await repayableLoan(user, input.loanId);
  checkDate(input.paidOn, loan.disbursedAt);

  let companyAccountId: string | null = null;
  if (input.method !== "CASH") {
    if (!input.referenceNo) throw badRequest("Transaction/UTR reference is required for UPI or bank payments");
    if (!input.companyAccountId) throw badRequest("Select the company account that received the money");
    const acc = await prisma.companyAccount.findFirst({ where: { id: input.companyAccountId, active: true } });
    if (!acc) throw badRequest("Payments must go to an active company account — never a personal account");
    companyAccountId = acc.id;
  }

  // Soft duplicate guard: same loan, amount and date entered within the last 2 minutes.
  const recentDup = await prisma.payment.findFirst({
    where: { loanId: loan.id, amountPaise: input.amount, paidOn: istDayStart(input.paidOn), status: { not: "REJECTED" }, createdAt: { gt: new Date(Date.now() - 120_000) } },
  });
  if (recentDup) throw conflict(`Possible duplicate of receipt ${recentDup.receiptNo}. Wait 2 minutes if this is a genuine second payment.`);

  const result = await prisma.$transaction(async (tx) => {
    const locked = await lockRepayableLoan(tx, loan.id);
    const payment = await tx.payment.create({
      data: {
        receiptNo: receiptNo(), loanId: loan.id, amountPaise: input.amount, paidOn: istDayStart(input.paidOn),
        method: input.method, referenceNo: input.referenceNo, bookReceiptNo: input.bookReceiptNo, companyAccountId,
        status: "CONFIRMED", source: user.role === "ADMIN" ? "ADMIN" : "COLLECTOR", collectedById: user.id,
        idempotencyKey: input.idempotencyKey, note: input.note,
      },
    });
    await assertNotOverpaid(tx, loan.id, locked.totalPayablePaise ?? 0);
    if (proof) await saveDocument(actor, proof, { type: "PAYMENT_PROOF", paymentId: payment.id }, tx);
    await audit(actor, { action: "PAYMENT_RECORD", entityType: "Payment", entityId: payment.id, newValues: { ...input, receiptNo: payment.receiptNo } }, tx);
    await syncLoanStatus(loan.id, tx);
    return { id: payment.id, receiptNo: payment.receiptNo };
  });
  return result;
}

/** Customer uploads proof of a payment they made; it counts only after staff confirm it. */
export async function submitCustomerProof(actor: Actor, input: z.infer<typeof customerProofSchema>, proof?: File) {
  if (actor.user.role !== "CUSTOMER") throw forbidden();
  if (!proof) throw badRequest("Attach the payment screenshot / स्क्रीनशॉट लगाएं");
  const prev = await replay(input.idempotencyKey, input.loanId);
  if (prev) return { id: prev.id, receiptNo: prev.receiptNo, replayed: true };
  const loan = await repayableLoan(actor.user, input.loanId);
  const request = await prisma.uploadRequest.findFirst({ where: { id: input.requestId, customerId: actor.user.customerId ?? "", kind: "PAYMENT_PROOF", status: "OPEN" } });
  if (!request || request.loanId !== loan.id) throw forbidden("Payment proof was not requested / भुगतान प्रमाण नहीं मांगा गया");
  checkDate(input.paidOn, loan.disbursedAt);
  if (input.method !== "CASH" && !input.referenceNo) throw badRequest("Enter the UPI/UTR transaction reference");
  const { requestId, ...fields } = input;
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        receiptNo: receiptNo(), loanId: loan.id, amountPaise: input.amount, paidOn: istDayStart(input.paidOn), method: input.method,
        referenceNo: input.referenceNo, status: "PENDING", source: "CUSTOMER", idempotencyKey: input.idempotencyKey, note: input.note,
      },
    });
    await saveDocument(actor, proof, { type: "PAYMENT_PROOF", paymentId: payment.id }, tx);
    const closed = await tx.uploadRequest.updateMany({ where: { id: requestId, status: "OPEN" }, data: { status: "DONE", paymentId: payment.id, closedById: actor.user.id, closedAt: new Date() } });
    if (closed.count !== 1) throw conflict("Already sent / पहले ही भेजा जा चुका है");
    await audit(actor, { action: "PAYMENT_PROOF_SUBMIT", entityType: "Payment", entityId: payment.id, newValues: { ...fields, requestId } }, tx);
    return { id: payment.id, receiptNo: payment.receiptNo };
  });
}

export async function reviewPayment(actor: Actor, paymentId: string, action: "CONFIRM" | "REJECT", note?: string) {
  if (actor.user.role === "CUSTOMER") throw forbidden();
  const payment = await prisma.payment.findFirst({ where: { AND: [{ id: paymentId }, paymentScope(actor.user)] }, include: { loan: true } });
  if (!payment) throw notFound();
  if (payment.status !== "PENDING") throw badRequest("Already reviewed");
  if (action === "CONFIRM" && !REPAYABLE_STATUSES.includes(payment.loan.status as LoanStatus)) throw badRequest("Loan is not repayable");
  await prisma.$transaction(async (tx) => {
    const locked = action === "CONFIRM" ? await lockRepayableLoan(tx, payment.loanId) : null;
    const res = await tx.payment.updateMany({
      where: { id: paymentId, status: "PENDING" },
      data: {
        status: action === "CONFIRM" ? "CONFIRMED" : "REJECTED", reviewedById: actor.user.id, reviewedAt: new Date(),
        collectedById: action === "CONFIRM" ? actor.user.id : undefined, note: note ? `${payment.note ?? ""} | Review: ${note}`.slice(0, 600) : undefined,
      },
    });
    if (res.count !== 1) throw new ApiError(409, "Already reviewed");
    if (locked) await assertNotOverpaid(tx, payment.loanId, locked.totalPayablePaise ?? 0);
    await audit(actor, { action: action === "CONFIRM" ? "PAYMENT_CONFIRM" : "PAYMENT_REJECT", entityType: "Payment", entityId: paymentId, oldValues: { status: "PENDING" }, newValues: { status: action === "CONFIRM" ? "CONFIRMED" : "REJECTED", note } }, tx);
    await syncLoanStatus(payment.loanId, tx);
  });
}

/**
 * Admin corrects the date of a recorded payment (e.g. entered on the wrong day). Amount, method and
 * receipt stay as they were; the change and its reason are audited and the loan status is re-derived.
 */
export async function changePaymentDate(actor: Actor, paymentId: string, paidOn: string, reason: string) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const payment = await prisma.payment.findFirst({ where: { AND: [{ id: paymentId }, paymentScope(actor.user)] }, include: { loan: { select: { disbursedAt: true } } } });
  if (!payment) throw notFound();
  if (payment.status === "REJECTED") throw badRequest("Rejected payments can't be changed / अस्वीकृत भुगतान नहीं बदल सकते");
  checkDate(paidOn, payment.loan.disbursedAt);
  const oldKey = istDateKey(payment.paidOn);
  if (oldKey === paidOn) return { id: payment.id, unchanged: true };
  await prisma.$transaction(async (tx) => {
    await lockRepayableLoan(tx, payment.loanId);
    await tx.payment.update({ where: { id: paymentId }, data: { paidOn: istDayStart(paidOn) } });
    // A "not received" note on the new day no longer applies once money is dated there.
    await tx.missedCollection.deleteMany({ where: { loanId: payment.loanId, day: istDayStart(paidOn) } });
    await audit(actor, { action: "PAYMENT_DATE_CHANGE", entityType: "Payment", entityId: paymentId, oldValues: { paidOn: oldKey }, newValues: { paidOn, reason } }, tx);
    await syncLoanStatus(payment.loanId, tx);
  });
  return { id: payment.id };
}

export async function listPendingPayments(user: SessionUser) {
  return prisma.payment.findMany({
    where: { AND: [paymentScope(user), { status: "PENDING" }] },
    include: { loan: { select: { id: true, loanNo: true, customer: { select: { name: true, customerNo: true } } } } },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
}

export async function getReceipt(user: SessionUser, paymentId: string) {
  const p = await prisma.payment.findFirst({
    where: { AND: [{ id: paymentId }, paymentScope(user)] },
    include: {
      collectedBy: { select: { name: true } },
      companyAccount: { select: { label: true, accountMasked: true } },
      loan: { select: { id: true, loanNo: true, totalPayablePaise: true, customer: { select: { name: true, customerNo: true } } } },
    },
  });
  if (!p) throw notFound();
  // Balance immediately after this payment (confirmed payments up to and including it).
  const paidUpTo = await prisma.payment.aggregate({
    where: { loanId: p.loanId, status: "CONFIRMED", OR: [{ paidOn: { lt: p.paidOn } }, { paidOn: p.paidOn, createdAt: { lte: p.createdAt } }] },
    _sum: { amountPaise: true },
  });
  const paid = paidUpTo._sum.amountPaise ?? 0;
  return { ...p, balanceAfterPaise: p.status === "CONFIRMED" ? Math.max(0, (p.loan.totalPayablePaise ?? 0) - paid) : null };
}
