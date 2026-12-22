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
import { LOAN_POLICY, policyViolations, processingFeeBounds, toTerms, usesTermDays } from "../policy";
import { istDateKey, istDayStart } from "../money";
import { MAX_DISBURSEMENT_PARTS, REPAYABLE_STATUSES, REQUIRED_KYC, type Frequency, type LoanStatus } from "../constants";
import { decisionSchema, disburseSchema, loanApplicationSchema } from "../validation";
import { saveDocument } from "./documents";
import { availableFromCollections } from "./investment";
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

/** Most extra files (photo / PDF / video / audio) attached to one loan application. */
export const MAX_LOAN_ATTACHMENTS = 3;

export async function createApplication(actor: Actor, input: z.infer<typeof loanApplicationSchema>, attachments: File[] = []) {
  if (attachments.length > MAX_LOAN_ATTACHMENTS) throw badRequest(`Up to ${MAX_LOAN_ATTACHMENTS} additional documents / अधिकतम ${MAX_LOAN_ATTACHMENTS} अतिरिक्त दस्तावेज़`);
  const customer = await prisma.customer.findFirst({ where: { AND: [{ id: input.customerId }, customerScope(actor.user)] } });
  if (!customer) throw notFound();
  const open = await prisma.loan.count({ where: { customerId: customer.id, status: { in: OPEN_STATUSES } } });
  if (open) throw conflict("Customer already has an open loan/application / ग्राहक का एक लोन पहले से चालू है");
  // Fee defaults to the policy default (1%); policy limits apply to collector proposals and admin approvals alike.
  const processingFee = input.processingFee ?? processingFeeBounds(input.requestedAmount).defaultPaise;
  const oneTime = input.frequency === "ONE_TIME";
  const instalments = oneTime ? 1 : input.requestedInstalments;
  const termDays = usesTermDays(input.frequency) ? input.termDays ?? null : null;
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
    await audit(actor, { action: "LOAN_APPLICATION_CREATE", entityType: "Loan", entityId: loan.id, newValues: { ...input, processingFee, attachments: attachments.length } }, tx);
    // Same transaction: if a file is rejected, no half-saved application is left behind.
    for (const f of attachments) await saveDocument(actor, f, { type: "LOAN_ATTACHMENT", loanId: loan.id }, tx);
    return { id: loan.id, loanNo: loan.loanNo };
  });
}

/** Staff add one more file (photo / PDF / video / audio) to a loan they can see, e.g. during review. */
export async function addLoanAttachment(actor: Actor, loanId: string, file: File | undefined) {
  if (actor.user.role === "CUSTOMER") throw forbidden();
  if (!file) throw badRequest("Choose a file / फ़ाइल चुनें");
  const loan = await scopedLoan(actor.user, loanId);
  if (["CLOSED", "WRITTEN_OFF", "REJECTED"].includes(loan.status)) throw badRequest("This loan is closed / यह लोन बंद है");
  const count = await prisma.document.count({ where: { loanId, type: "LOAN_ATTACHMENT", deletedAt: null } });
  if (count >= 10) throw badRequest("Up to 10 additional documents per loan / प्रति लोन अधिकतम 10");
  return prisma.$transaction(async (tx) => {
    const doc = await saveDocument(actor, file, { type: "LOAN_ATTACHMENT", loanId }, tx);
    return { id: doc.id };
  });
}

/** Rejects terms outside the loan policy (src/lib/policy.ts) with all reasons listed. */
function enforcePolicy(i: Parameters<typeof policyViolations>[0]) {
  const v = policyViolations(i);
  if (v.length) throw badRequest(v.join(" · "));
}

/** Required KYC the customer still lacks (documents not made optional by admin, Aadhaar and bank numbers). */
async function missingKyc(customerId: string): Promise<string[]> {
  const [docs, customer] = await Promise.all([
    prisma.document.findMany({ where: { customerId, deletedAt: null }, select: { type: true } }),
    prisma.customer.findUniqueOrThrow({ where: { id: customerId }, select: { aadhaarEnc: true, bankAccountEnc: true, aadhaarBothSides: true, kycOptional: true } }),
  ]);
  const have = new Set(docs.map((d) => d.type));
  const missing: string[] = REQUIRED_KYC.filter((t) => !have.has(t) && !customer.kycOptional.includes(t) && !(t === "AADHAAR_BACK" && customer.aadhaarBothSides));
  if (!customer.aadhaarEnc) missing.push("AADHAAR_NUMBER");
  if (!customer.bankAccountEnc) missing.push("BANK_ACCOUNT");
  return missing;
}

/**
 * Moves a draft to SUBMITTED. When required KYC is missing, a collector's draft goes to KYC_PENDING;
 * an admin's goes through anyway (owner decision, Dec 2026) and what was missing is audited.
 */
export async function submitApplication(actor: Actor, loanId: string) {
  if (actor.user.role === "CUSTOMER") throw forbidden();
  const loan = await scopedLoan(actor.user, loanId);
  if (!["DRAFT", "KYC_PENDING"].includes(loan.status)) throw badRequest("Only draft applications can be submitted");
  const missing = await missingKyc(loan.customerId);
  const status: LoanStatus = missing.length && actor.user.role !== "ADMIN" ? "KYC_PENDING" : "SUBMITTED";
  await prisma.$transaction(async (tx) => {
    await tx.loan.update({ where: { id: loanId }, data: { status, submittedAt: status === "SUBMITTED" ? new Date() : null } });
    await audit(actor, { action: "LOAN_SUBMIT", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: { status, missing } }, tx);
  });
  return { status, missing };
}

/**
 * Checks the date the money was given (today or earlier) and the first collection date. For one-time
 * loans the repayment date fixes the term, so the disclosed APR is kept in step with it.
 */
function checkDates(terms: TermsInput, givenOn: string, firstDueDate: string) {
  if (givenOn > istDateKey()) throw badRequest("Date given cannot be in the future / पैसे देने की तारीख भविष्य की नहीं हो सकती");
  if (firstDueDate <= givenOn) throw badRequest("First collection date must be after the date given / वसूली की तारीख पैसे देने के बाद की हो");
  const firstDue = istDayStart(firstDueDate);
  if (terms.frequency !== "ONE_TIME") return { firstDue, term: {} };
  const days = Math.round((firstDue.getTime() - istDayStart(givenOn).getTime()) / 86_400_000);
  const max = LOAN_POLICY.oneTimeDays.max;
  if (days > max) throw badRequest(`Repayment date must be within ${max} days of disbursement / वापसी तिथि ${max} दिन के अंदर हो`);
  return { firstDue, term: { termDays: days, aprBps: computeAprBps({ ...terms, termDays: days }) } };
}

/** The part taken from collections cannot exceed the amount handed over or what is actually available. */
async function checkMoneySource(fromCollections: number, net: number, db: Db = prisma) {
  if (fromCollections > net) throw badRequest("Amount from collections is more than the amount given / वसूली से ली राशि दी गई राशि से अधिक है");
  if (fromCollections === 0) return;
  const available = await availableFromCollections(db);
  if (fromCollections > available) throw badRequest(`Only ₹${(available / 100).toFixed(2)} is available from collections / वसूली में केवल ₹${(available / 100).toFixed(2)} उपलब्ध है`);
}

export async function decideApplication(actor: Actor, loanId: string, input: z.infer<typeof decisionSchema>) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const loan = await scopedLoan(actor.user, loanId);
  if (!["SUBMITTED", "KYC_PENDING"].includes(loan.status)) throw badRequest("Only submitted applications can be decided / केवल जमा आवेदन");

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

  // Documents, checklist and remarks are optional for admin (owner decision, Dec 2026). The checklist is
  // stored exactly as ticked, and any missing KYC goes into the audit log.
  const c = { kyc: false, affordability: false, documents: false, fraud: false, ...input.checklist };
  const missing = await missingKyc(loan.customerId);
  const t = input.terms;
  // Admin approval is bound by the same product policy as the collector's proposal.
  const policyInput = { givenPaise: t.principal, collectPaise: t.totalToCollect, feePaise: t.processingFee, instalments: t.instalmentCount, frequency: t.frequency, skipSundays: t.skipSundays, termDays: t.termDays ?? null };
  enforcePolicy(policyInput);
  const terms: TermsInput = toTerms(policyInput);
  const computed = computeTerms(terms);
  if (computed.instalmentPaise <= 0) throw badRequest("Instalment amount too small");
  if (!input.givenOn !== !input.firstDueDate) throw badRequest("Give both dates / दोनों तारीख भरें");
  const dates = input.givenOn && input.firstDueDate ? checkDates(terms, input.givenOn, input.firstDueDate) : null;
  await checkMoneySource(input.fromCollections ?? 0, terms.principalPaise - terms.processingFeePaise);
  const aprBps = computeAprBps(terms);
  const data = {
    status: "APPROVED", decisionReason: input.reason ?? null, submittedAt: loan.submittedAt ?? new Date(), decidedById: actor.user.id, decidedAt: new Date(),
    reviewChecklist: JSON.stringify(c),
    principalPaise: terms.principalPaise, interestRateBps: flatRateBps(terms.principalPaise, terms.totalInterestPaise), processingFeePaise: terms.processingFeePaise,
    frequency: terms.frequency, skipSundays: terms.skipSundays, termDays: terms.termDays ?? null,
    instalmentCount: terms.instalmentCount, instalmentPaise: computed.instalmentPaise,
    totalInterestPaise: computed.totalInterestPaise, totalPayablePaise: computed.totalPayablePaise, aprBps,
    // Carried into the disbursement form; the money counts as given only once that is recorded with proof.
    givenOn: input.givenOn ? istDayStart(input.givenOn) : null, firstDueDate: dates?.firstDue ?? null, fromCollectionsPaise: input.fromCollections ?? null,
    ...dates?.term,
  };
  await prisma.$transaction(async (tx) => {
    await tx.loan.update({ where: { id: loanId }, data });
    await audit(actor, { action: "LOAN_APPROVE", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: { ...data, missingKyc: missing } }, tx);
  });
  return { status: "APPROVED", ...computed, aprBps: data.aprBps };
}

export async function disburseLoan(actor: Actor, loanId: string, input: z.infer<typeof disburseSchema>, proofs: File[]) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  if (!proofs.length) throw badRequest("Upload disbursement proof / भुगतान प्रमाण अपलोड करें");
  if (proofs.length > MAX_DISBURSEMENT_PARTS) throw badRequest(`Up to ${MAX_DISBURSEMENT_PARTS} proof files / अधिकतम ${MAX_DISBURSEMENT_PARTS} फ़ाइलें`);
  const loan = await scopedLoan(actor.user, loanId);
  if (loan.status !== "APPROVED") throw badRequest("Only approved loans can be disbursed");
  const terms = termsOf(loan);
  if (!terms) throw badRequest("Loan terms missing");
  const net = terms.principalPaise - terms.processingFeePaise;
  const { parts } = input;
  if (parts.reduce((s, p) => s + p.amount, 0) !== net) throw badRequest(`Disbursed amount must equal principal minus processing fee (₹${(net / 100).toFixed(2)}) / कुल जारी राशि ₹${(net / 100).toFixed(2)} होनी चाहिए`);
  if (new Set(parts.map((p) => p.reference)).size !== parts.length) throw badRequest("Each payment needs its own UTR / reference / हर भुगतान का UTR अलग होना चाहिए");
  const accountIds = [...new Set(parts.map((p) => p.companyAccountId))];
  if ((await prisma.companyAccount.count({ where: { id: { in: accountIds }, active: true } })) !== accountIds.length) throw badRequest("Select an active company account (personal accounts not allowed)");
  const { firstDue, term } = checkDates(terms, input.disbursedOn, input.firstDueDate);
  const fromCollectionsPaise = input.fromCollections ?? 0;
  const schedule = buildSchedule(terms, firstDue);
  await prisma.$transaction(async (tx) => {
    // One disbursement at a time, so two loans cannot both use the same collected money.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('loan-money-source'))`;
    await checkMoneySource(fromCollectionsPaise, net, tx);
    await tx.instalment.createMany({ data: schedule.map((s) => ({ ...s, loanId })) });
    const data = {
      status: "DISBURSED", disbursedAt: istDayStart(input.disbursedOn), disbursedAmountPaise: net,
      disbursementMode: parts[0].mode, disbursementRef: parts[0].reference, companyAccountId: parts[0].companyAccountId,
      disbursedById: actor.user.id, firstDueDate: firstDue,
      givenOn: istDayStart(input.disbursedOn), fromCollectionsPaise, ...term,
    };
    await tx.loan.update({ where: { id: loanId }, data });
    const partRows = parts.map((p, i) => ({ seq: i + 1, amountPaise: p.amount, mode: p.mode, reference: p.reference, companyAccountId: p.companyAccountId }));
    await tx.disbursementPart.createMany({ data: partRows.map((p) => ({ ...p, loanId })) });
    for (const proof of proofs) await saveDocument(actor, proof, { type: "DISBURSEMENT_PROOF", loanId }, tx);
    await audit(actor, { action: "LOAN_DISBURSE", entityType: "Loan", entityId: loanId, oldValues: { status: loan.status }, newValues: { ...data, parts: partRows, instalments: schedule.length } }, tx);
  });
  return { status: "DISBURSED", instalments: schedule.length };
}

/** Commission paid to the collector for one loan. Never part of the customer's balance; admin only. */
export async function setCommission(actor: Actor, loanId: string, commissionPaise: number) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  await scopedLoan(actor.user, loanId);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Loan" WHERE id = ${loanId} FOR UPDATE`; // so the audited old value is the real one
    const loan = await tx.loan.findUniqueOrThrow({ where: { id: loanId }, select: { disbursedAt: true, principalPaise: true, commissionPaise: true, collectorId: true } });
    if (!loan.disbursedAt) throw badRequest("Add commission after the loan money is given / कमीशन लोन का पैसा देने के बाद जोड़ें");
    if (commissionPaise > (loan.principalPaise ?? 0)) throw badRequest("Commission cannot be more than the loan amount / कमीशन लोन राशि से ज़्यादा नहीं हो सकता");
    if (commissionPaise !== loan.commissionPaise) {
      await tx.loan.update({ where: { id: loanId }, data: { commissionPaise } });
      await audit(actor, { action: "LOAN_COMMISSION_SET", entityType: "Loan", entityId: loanId, oldValues: { commissionPaise: loan.commissionPaise }, newValues: { commissionPaise, collectorId: loan.collectorId } }, tx);
    }
    return { commissionPaise };
  });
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
      disbursementParts: { orderBy: { seq: "asc" }, select: { seq: true, amountPaise: true, mode: true, reference: true, companyAccount: { select: { label: true, accountMasked: true } } } },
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
    disbursementParts: user.role === "CUSTOMER" ? [] : rest.disbursementParts,
    fromCollectionsPaise: user.role === "ADMIN" ? rest.fromCollectionsPaise : null, // owner's own finances
    commissionPaise: user.role === "ADMIN" ? rest.commissionPaise : null,
    aprBps: user.role === "CUSTOMER" ? null : rest.aprBps, // not shown to customers (owner decision)
    ledger,
    terms: termsOf(loan),
  };
}
