import "server-only";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { audit } from "../audit";
import { customerScope, loanScope } from "../access";
import { randomCode } from "../crypto";
import { env } from "../env";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { computeLedger } from "../ledger";
import { buildSchedule, computeAprBps, computeTerms, flatRateBps, type TermsInput } from "../loan-calc";
import { LOAN_POLICY, policyViolations, processingFeeBounds, toTerms } from "../policy";
import { istDateKey, istDayStart } from "../money";
import { REPAYABLE_STATUSES, REQUIRED_KYC, type Frequency, type LoanStatus } from "../constants";
import { decisionSchema, disburseSchema, loanApplicationSchema } from "../validation";
import { saveDocument } from "./documents";
import type { Actor, SessionUser } from "../auth-types";

type Db = Prisma.TransactionClient | typeof prisma;
const OPEN_STATUSES: LoanStatus[] = ["DRAFT", "KYC_PENDING", "SUBMITTED", "APPROVED", "DISBURSED", "ACTIVE", "OVERDUE"];

async function scopedLoan(user: SessionUser, id: string, db: Db = prisma) {
  const loan = await db.loan.findFirst({ where: { AND: [{ id }, loanScope(user)] } });
  if (!loan) throw notFound();
  return loan;
}

export function termsOf(loan: {
  principalPaise: number | null; totalInterestPaise: number | null; processingFeePaise: number | null;
  instalmentCount: number | null; frequency: string | null; skipSundays: boolean; termDays?: number | null;
}): TermsInput | null {
  if (loan.principalPaise == null || loan.totalInterestPaise == null || loan.instalmentCount == null || !loan.frequency) return null;
  return {
    principalPaise: loan.principalPaise, totalInterestPaise: loan.totalInterestPaise, processingFeePaise: loan.processingFeePaise ?? 0,
    instalmentCount: loan.instalmentCount, frequency: loan.frequency as Frequency, skipSundays: loan.skipSundays,
    termDays: loan.termDays ?? null,
  };
}

export async function createApplication(actor: Actor, input: z.infer<typeof loanApplicationSchema>) {
  const customer = await prisma.customer.findFirst({ where: { AND: [{ id: input.customerId }, customerScope(actor.user)] } });
  if (!customer) throw notFound();
  const open = await prisma.loan.count({ where: { customerId: customer.id, status: { in: OPEN_STATUSES } } });
  if (open) throw conflict("Customer already has an open loan/application / ग्राहक का एक लोन पहले से चालू है");
  // Fee defaults to the policy default (1%); policy limits apply to collector proposals and admin approvals alike.
  const processingFee = input.processingFee ?? processingFeeBounds(input.requestedAmount).defaultPaise;
  const oneTime = input.frequency === "ONE_TIME";
  const instalments = oneTime ? 1 : input.requestedInstalments;
  const termDays = oneTime ? input.termDays ?? null : null;
  const skipSundays = input.frequency === "DAILY" && input.skipSundays;
  enforcePolicy({ givenPaise: input.requestedAmount, collectPaise: input.totalToCollect, feePaise: processingFee, instalments, frequency: input.frequency, skipSundays, termDays });
  return prisma.$transaction(async (tx) => {
    const loan = await tx.loan.create({
      data: {
        loanNo: `LN${randomCode(8)}`, customerId: customer.id, collectorId: customer.collectorId, status: "DRAFT",
        requestedAmountPaise: input.requestedAmount, requestedInstalments: instalments,
        requestedFrequency: input.frequency, requestedTermDays: termDays,
        requestedTotalPaise: input.totalToCollect, requestedProcessingFeePaise: processingFee, requestedSkipSundays: skipSundays,
        purpose: input.purpose, createdById: actor.user.id,
      },
    });
    await audit(actor, { action: "LOAN_APPLICATION_CREATE", entityType: "Loan", entityId: loan.id, newValues: { ...input, processingFee } }, tx);
    return { id: loan.id, loanNo: loan.loanNo };
  });
}

/** Rejects terms outside the loan policy (src/lib/policy.ts) with all reasons listed. */
function enforcePolicy(i: Parameters<typeof policyViolations>[0]) {
  const v = policyViolations(i);
  if (v.length) throw badRequest(v.join(" · "));
}

/** Moves a draft to SUBMITTED, or to KYC_PENDING when required KYC is missing. */
export async function submitApplication(actor: Actor, loanId: string) {
  if (actor.user.role === "CUSTOMER") throw forbidden();
  const loan = await scopedLoan(actor.user, loanId);
  if (!["DRAFT", "KYC_PENDING"].includes(loan.status)) throw badRequest("Only draft applications can be submitted");
  const [docs, customer] = await Promise.all([
    prisma.document.findMany({ where: { customerId: loan.customerId, deletedAt: null }, select: { type: true } }),
    prisma.customer.findUniqueOrThrow({ where: { id: loan.customerId }, select: { aadhaarEnc: true, bankAccountEnc: true, aadhaarBothSides: true, kycOptional: true } }),
  ]);
  const have = new Set(docs.map((d) => d.type));
  const missing: string[] = REQUIRED_KYC.filter((t) => !have.has(t) && !customer.kycOptional.includes(t) && !(t === "AADHAAR_BACK" && customer.aadhaarBothSides));
  if (!customer.aadhaarEnc) missing.push("AADHAAR_NUMBER");
  if (!customer.bankAccountEnc) missing.push("BANK_ACCOUNT");
  const status: LoanStatus = missing.length ? "KYC_PENDING" : "SUBMITTED";
  await prisma.$transaction(async (tx) => {
    await tx.loan.update({ where: { id: loanId }, data: { status, submittedAt: status === "SUBMITTED" ? new Date() : null } });
    await audit(actor, { action: "LOAN_SUBMIT", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: { status, missing } }, tx);
  });
  return { status, missing };
}

export async function decideApplication(actor: Actor, loanId: string, input: z.infer<typeof decisionSchema>) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const loan = await scopedLoan(actor.user, loanId);
  if (loan.status !== "SUBMITTED") throw badRequest("Only submitted applications can be decided / केवल जमा आवेदन");

  if (input.decision === "REJECT") {
    await prisma.$transaction(async (tx) => {
      await tx.loan.update({
        where: { id: loanId },
        data: { status: "REJECTED", decisionReason: input.reason, decidedById: actor.user.id, decidedAt: new Date(), reviewChecklist: JSON.stringify(input.checklist ?? {}) },
      });
      await audit(actor, { action: "LOAN_REJECT", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: { status: "REJECTED", reason: input.reason } }, tx);
    });
    return { status: "REJECTED" };
  }

  const c = input.checklist;
  if (!(c.kyc && c.affordability && c.documents && c.fraud)) {
    throw badRequest("Complete all review checks before approval / स्वीकृति से पहले सभी जांच पूरी करें");
  }
  const t = input.terms;
  // Admin approval is bound by the same product policy as the collector's proposal.
  const policyInput = { givenPaise: t.principal, collectPaise: t.totalToCollect, feePaise: t.processingFee, instalments: t.instalmentCount, frequency: t.frequency, skipSundays: t.skipSundays, termDays: t.termDays ?? null };
  enforcePolicy(policyInput);
  const terms: TermsInput = toTerms(policyInput);
  const computed = computeTerms(terms);
  if (computed.instalmentPaise <= 0) throw badRequest("Instalment amount too small");
  const aprBps = computeAprBps(terms);
  const data = {
    status: "APPROVED", decisionReason: input.reason, decidedById: actor.user.id, decidedAt: new Date(),
    reviewChecklist: JSON.stringify(c),
    principalPaise: terms.principalPaise, interestRateBps: flatRateBps(terms.principalPaise, terms.totalInterestPaise), processingFeePaise: terms.processingFeePaise,
    frequency: terms.frequency, skipSundays: terms.skipSundays, termDays: terms.termDays ?? null,
    instalmentCount: terms.instalmentCount, instalmentPaise: computed.instalmentPaise,
    totalInterestPaise: computed.totalInterestPaise, totalPayablePaise: computed.totalPayablePaise, aprBps,
  };
  await prisma.$transaction(async (tx) => {
    await tx.loan.update({ where: { id: loanId }, data });
    await audit(actor, { action: "LOAN_APPROVE", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: data }, tx);
  });
  return { status: "APPROVED", ...computed, aprBps };
}

export async function disburseLoan(actor: Actor, loanId: string, input: z.infer<typeof disburseSchema>, proof: File | undefined) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  if (!proof) throw badRequest("Upload disbursement proof / भुगतान प्रमाण अपलोड करें");
  const loan = await scopedLoan(actor.user, loanId);
  if (loan.status !== "APPROVED") throw badRequest("Only approved loans can be disbursed");
  const terms = termsOf(loan);
  if (!terms) throw badRequest("Loan terms missing");
  const net = terms.principalPaise - terms.processingFeePaise;
  if (input.amount !== net) throw badRequest(`Disbursed amount must equal principal minus processing fee (₹${(net / 100).toFixed(2)})`);
  const account = await prisma.companyAccount.findFirst({ where: { id: input.companyAccountId, active: true } });
  if (!account) throw badRequest("Select an active company account (personal accounts not allowed)");
  const today = istDateKey();
  if (input.disbursedOn > today) throw badRequest("Disbursement date cannot be in the future");
  if (input.firstDueDate <= input.disbursedOn) throw badRequest("First due date must be after disbursement date");

  const firstDue = istDayStart(input.firstDueDate);
  // One-time loans: the repayment date chosen here fixes the term; keep the disclosed APR in step with it.
  const oneTime = terms.frequency === "ONE_TIME"
    ? (() => {
        const days = Math.round((firstDue.getTime() - istDayStart(input.disbursedOn).getTime()) / 86_400_000);
        const max = LOAN_POLICY.oneTimeDays.max;
        if (days > max) throw badRequest(`Repayment date must be within ${max} days of disbursement / वापसी तिथि ${max} दिन के अंदर हो`);
        return { termDays: days, aprBps: computeAprBps({ ...terms, termDays: days }) };
      })()
    : {};
  const schedule = buildSchedule(terms, firstDue);
  await prisma.$transaction(async (tx) => {
    await tx.instalment.createMany({ data: schedule.map((s) => ({ ...s, loanId })) });
    const data = {
      status: "DISBURSED", disbursedAt: istDayStart(input.disbursedOn), disbursedAmountPaise: input.amount,
      disbursementMode: input.mode, disbursementRef: input.reference, companyAccountId: account.id,
      disbursedById: actor.user.id, firstDueDate: firstDue, ...oneTime,
    };
    await tx.loan.update({ where: { id: loanId }, data });
    await saveDocument(actor, proof, { type: "DISBURSEMENT_PROOF", loanId }, tx);
    await audit(actor, { action: "LOAN_DISBURSE", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: { ...data, instalments: schedule.length } }, tx);
  });
  return { status: "DISBURSED", instalments: schedule.length };
}

export async function writeOffLoan(actor: Actor, loanId: string, reason: string) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const loan = await scopedLoan(actor.user, loanId);
  if (!REPAYABLE_STATUSES.includes(loan.status as LoanStatus)) throw badRequest("Only active/overdue loans can be written off");
  await prisma.$transaction(async (tx) => {
    await tx.loan.update({ where: { id: loanId }, data: { status: "WRITTEN_OFF", writeOffReason: reason } });
    await audit(actor, { action: "LOAN_WRITE_OFF", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: { status: "WRITTEN_OFF", reason } }, tx);
  });
}

/** Ledger from confirmed payments. */
export function ledgerFor(loan: { totalPayablePaise: number | null; instalments: { seq: number; dueDate: Date; amountPaise: number }[]; payments: { amountPaise: number; paidOn: Date; status: string }[] }) {
  return computeLedger(
    loan.totalPayablePaise ?? 0,
    loan.instalments,
    loan.payments.filter((p) => p.status === "CONFIRMED"),
    new Date(),
    env().overdueGraceDays,
  );
}

/** Re-derives DISBURSED / ACTIVE / OVERDUE / CLOSED from the ledger. */
export async function syncLoanStatus(loanId: string, db: Db = prisma) {
  const loan = await db.loan.findUnique({
    where: { id: loanId },
    include: { instalments: true, payments: { select: { amountPaise: true, paidOn: true, status: true } } },
  });
  if (!loan || !REPAYABLE_STATUSES.includes(loan.status as LoanStatus)) return;
  const l = ledgerFor(loan);
  let next: LoanStatus;
  if (l.outstandingPaise <= 0) next = "CLOSED";
  else if (l.overduePaise > 0) next = "OVERDUE";
  else if (l.paidPaise > 0) next = "ACTIVE";
  else next = "DISBURSED";
  if (next !== loan.status) {
    await db.loan.update({ where: { id: loanId }, data: { status: next, closedAt: next === "CLOSED" ? new Date() : null } });
    await audit(null, { action: "LOAN_STATUS_CHANGE", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: { status: next } }, db);
  }
}

/** Refresh statuses of repayable loans visible to the user (cheap for small portfolios; use a cron at scale). */
export async function syncVisibleLoans(user: SessionUser) {
  const loans = await prisma.loan.findMany({ where: { AND: [loanScope(user), { status: { in: REPAYABLE_STATUSES } }] }, select: { id: true } });
  for (const l of loans) await syncLoanStatus(l.id);
}

export async function listLoans(user: SessionUser, status?: string) {
  return prisma.loan.findMany({
    where: { AND: [loanScope(user), status ? { status } : {}] },
    select: {
      id: true, loanNo: true, status: true, requestedAmountPaise: true, principalPaise: true, totalPayablePaise: true,
      instalmentPaise: true, frequency: true, createdAt: true, submittedAt: true, disbursedAt: true,
      customer: { select: { id: true, name: true, customerNo: true, mobile: true } },
      collector: { select: { id: true, name: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 300,
  });
}

export async function getLoanDetail(user: SessionUser, id: string) {
  await prisma.loan.findFirst({ where: { AND: [{ id }, loanScope(user)] }, select: { id: true } }).then((l) => {
    if (!l) throw notFound();
  });
  await syncLoanStatus(id);
  const loan = await prisma.loan.findUniqueOrThrow({
    where: { id },
    include: {
      customer: { select: { id: true, name: true, customerNo: true, mobile: true, address: true } },
      collector: { select: { id: true, name: true, mobile: true } },
      companyAccount: { select: { label: true, accountMasked: true } },
      instalments: { orderBy: { seq: "asc" } },
      payments: {
        orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
        select: {
          id: true, receiptNo: true, amountPaise: true, paidOn: true, method: true, referenceNo: true, status: true,
          source: true, createdAt: true, note: true, collectedBy: { select: { name: true } },
        },
      },
    },
  });
  const ledger = ledgerFor(loan);
  const { reviewChecklist, monthlyIncomePaise, ...rest } = loan;
  return {
    ...rest,
    // Review notes & income are internal; customers don't see them.
    reviewChecklist: user.role === "ADMIN" ? (reviewChecklist ? JSON.parse(reviewChecklist) : null) : null,
    monthlyIncomePaise: user.role === "CUSTOMER" ? null : monthlyIncomePaise,
    aprBps: user.role === "CUSTOMER" ? null : rest.aprBps, // not shown to customers (owner decision)
    ledger,
    terms: termsOf(loan),
  };
}
