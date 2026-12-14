import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { loanScope, paymentScope } from "../access";
import { istDateKey, istDayEnd, istDayStart } from "../money";
import { REPAYABLE_STATUSES } from "../constants";
import { ledgerFor, syncVisibleLoans } from "./loans";
import type { SessionUser } from "../auth-types";

async function portfolio(where: Prisma.LoanWhereInput) {
  const loans = await prisma.loan.findMany({
    where: { AND: [where, { status: { in: REPAYABLE_STATUSES } }] },
    include: {
      instalments: { select: { seq: true, dueDate: true, amountPaise: true } },
      payments: { select: { amountPaise: true, paidOn: true, status: true } },
      customer: { select: { id: true, name: true, customerNo: true, mobile: true, address: true, district: true, pincode: true } },
      collector: { select: { id: true, name: true } },
    },
  });
  return loans.map((l) => ({ loan: l, ledger: ledgerFor(l) }));
}

/**
 * What is expected to come in today: instalments falling due today plus dues left unpaid from
 * earlier days (as they stood at the start of today), and how much of it is already collected.
 * Payments are applied oldest-first, so unpaid earlier dues = dues before today − paid before today.
 */
function todayPlan(book: Awaited<ReturnType<typeof portfolio>>, todayKey: string) {
  const start = istDayStart(todayKey).getTime();
  const end = istDayEnd(todayKey).getTime();
  const byCollector = new Map<string, { name: string; expectedPaise: number; remainingPaise: number; customers: number }>();
  let scheduledPaise = 0, carriedPaise = 0, remainingPaise = 0, customersToVisit = 0;
  for (const { loan, ledger } of book) {
    let todayDue = 0, dueBefore = 0;
    for (const i of loan.instalments) {
      const t = i.dueDate.getTime();
      if (t < start) dueBefore += i.amountPaise;
      else if (t < end) todayDue += i.amountPaise;
    }
    const paidBefore = loan.payments
      .filter((p) => p.status === "CONFIRMED" && p.paidOn.getTime() < start)
      .reduce((sum, p) => sum + p.amountPaise, 0);
    // Paid ahead earlier? Then today's instalment may already be covered.
    const expected = Math.max(0, dueBefore + todayDue - paidBefore);
    const scheduled = Math.min(todayDue, expected);
    const carried = expected - scheduled;
    scheduledPaise += scheduled;
    carriedPaise += carried;
    remainingPaise += ledger.arrearsPaise;
    if (ledger.arrearsPaise > 0) customersToVisit++;
    const c = byCollector.get(loan.collector.id) ?? { name: loan.collector.name, expectedPaise: 0, remainingPaise: 0, customers: 0 };
    c.expectedPaise += expected;
    c.remainingPaise += ledger.arrearsPaise;
    if (ledger.arrearsPaise > 0) c.customers++;
    byCollector.set(loan.collector.id, c);
  }
  return { scheduledPaise, carriedPaise, expectedPaise: scheduledPaise + carriedPaise, remainingPaise, customersToVisit, byCollector };
}

export async function adminDashboard(user: SessionUser) {
  await syncVisibleLoans(user);
  const today = istDateKey();
  const [disbursed, collected, todayAgg, pendingApps, pendingVerify, openGrievances, collectors, book, awaitingDisbursal] = await Promise.all([
    prisma.loan.aggregate({ where: { disbursedAt: { not: null } }, _sum: { disbursedAmountPaise: true }, _count: true }),
    prisma.payment.aggregate({ where: { status: "CONFIRMED" }, _sum: { amountPaise: true } }),
    prisma.payment.aggregate({ where: { status: "CONFIRMED", paidOn: { gte: istDayStart(today), lt: istDayEnd(today) } }, _sum: { amountPaise: true }, _count: true }),
    prisma.loan.count({ where: { status: "SUBMITTED" } }),
    prisma.payment.count({ where: { status: "PENDING" } }),
    prisma.grievance.count({ where: { status: "OPEN" } }),
    prisma.user.count({ where: { role: "COLLECTOR", status: "ACTIVE" } }),
    portfolio({}),
    prisma.loan.count({ where: { status: "APPROVED" } }),
  ]);
  const plan = todayPlan(book, today);
  const collectedByCollector = await prisma.payment.groupBy({
    by: ["collectedById"],
    where: { status: "CONFIRMED", paidOn: { gte: istDayStart(today), lt: istDayEnd(today) } },
    _sum: { amountPaise: true },
  });
  const collectedMap = new Map(collectedByCollector.map((r) => [r.collectedById ?? "", r._sum.amountPaise ?? 0]));
  const outstanding = book.reduce((s, b) => s + b.ledger.outstandingPaise, 0);
  const overdue = book.filter((b) => b.ledger.overduePaise > 0);
  return {
    today: {
      expectedPaise: plan.expectedPaise,
      scheduledPaise: plan.scheduledPaise,
      carriedPaise: plan.carriedPaise,
      remainingPaise: plan.remainingPaise,
      customersToVisit: plan.customersToVisit,
      collectors: [...plan.byCollector.entries()]
        .map(([id, c]) => ({ id, ...c, collectedPaise: collectedMap.get(id) ?? 0 }))
        .sort((a, b) => b.expectedPaise - a.expectedPaise),
    },
    awaitingDisbursal,
    totalDisbursedPaise: disbursed._sum.disbursedAmountPaise ?? 0,
    loansDisbursed: disbursed._count,
    totalCollectedPaise: collected._sum.amountPaise ?? 0,
    outstandingPaise: outstanding,
    overduePaise: overdue.reduce((s, b) => s + b.ledger.overduePaise, 0),
    overdueLoans: overdue.length,
    activeLoans: book.length,
    activeCustomers: new Set(book.map((b) => b.loan.customerId)).size,
    todayCollectedPaise: todayAgg._sum.amountPaise ?? 0,
    todayPayments: todayAgg._count,
    pendingApps, pendingVerify, openGrievances, collectors,
  };
}

export async function collectorDashboard(user: SessionUser) {
  await syncVisibleLoans(user);
  const today = istDateKey();
  const [book, todayAgg, apps] = await Promise.all([
    portfolio(loanScope(user)),
    prisma.payment.aggregate({
      where: { collectedById: user.id, status: "CONFIRMED", paidOn: { gte: istDayStart(today), lt: istDayEnd(today) } },
      _sum: { amountPaise: true }, _count: true,
    }),
    prisma.loan.groupBy({ by: ["status"], where: { collectorId: user.id, status: { in: ["DRAFT", "KYC_PENDING", "SUBMITTED", "APPROVED", "REJECTED"] } }, _count: true }),
  ]);
  const dueList = book
    .filter((b) => b.ledger.arrearsPaise > 0)
    .map((b) => ({
      loanId: b.loan.id, loanNo: b.loan.loanNo, status: b.loan.status, customer: b.loan.customer,
      dueNowPaise: b.ledger.arrearsPaise, overduePaise: b.ledger.overduePaise, daysOverdue: b.ledger.daysOverdue,
      instalmentPaise: b.loan.instalmentPaise ?? 0, outstandingPaise: b.ledger.outstandingPaise,
    }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue);
  return {
    dueList,
    dueTodayPaise: dueList.reduce((s, d) => s + d.dueNowPaise, 0),
    collectedTodayPaise: todayAgg._sum.amountPaise ?? 0,
    collectedTodayCount: todayAgg._count,
    activeLoans: book.length,
    overdueLoans: book.filter((b) => b.ledger.overduePaise > 0).length,
    apps: Object.fromEntries(apps.map((a) => [a.status, a._count])) as Record<string, number>,
  };
}

export async function dailyCollection(user: SessionUser, dateKey: string, collectorId?: string) {
  const where: Prisma.PaymentWhereInput = {
    AND: [paymentScope(user), { status: "CONFIRMED", paidOn: { gte: istDayStart(dateKey), lt: istDayEnd(dateKey) } }, collectorId ? { collectedById: collectorId } : {}],
  };
  const rows = await prisma.payment.findMany({
    where,
    include: { collectedBy: { select: { id: true, name: true } }, loan: { select: { id: true, loanNo: true, customer: { select: { name: true, customerNo: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  const byMethod: Record<string, number> = {};
  const byCollector: Record<string, { name: string; amountPaise: number; count: number }> = {};
  for (const r of rows) {
    byMethod[r.method] = (byMethod[r.method] ?? 0) + r.amountPaise;
    const k = r.collectedBy?.id ?? "self";
    byCollector[k] ??= { name: r.collectedBy?.name ?? "—", amountPaise: 0, count: 0 };
    byCollector[k].amountPaise += r.amountPaise;
    byCollector[k].count++;
  }
  return { rows, totalPaise: rows.reduce((s, r) => s + r.amountPaise, 0), byMethod, byCollector };
}

export async function overdueReport(user: SessionUser) {
  await syncVisibleLoans(user);
  const book = await portfolio(loanScope(user));
  return book
    .filter((b) => b.ledger.overduePaise > 0)
    .map((b) => ({
      loanId: b.loan.id, loanNo: b.loan.loanNo, customer: b.loan.customer, collector: b.loan.collector,
      overduePaise: b.ledger.overduePaise, daysOverdue: b.ledger.daysOverdue, outstandingPaise: b.ledger.outstandingPaise,
      lastPaidOn: b.loan.payments.filter((p) => p.status === "CONFIRMED").sort((x, y) => +y.paidOn - +x.paidOn)[0]?.paidOn ?? null,
    }))
    .sort((a, b) => b.daysOverdue - a.daysOverdue);
}

export async function collectorPerformance(fromKey: string, toKey: string) {
  const from = istDayStart(fromKey);
  const to = istDayEnd(toKey);
  const [collectors, book] = await Promise.all([
    prisma.user.findMany({ where: { role: "COLLECTOR" }, select: { id: true, name: true, status: true, _count: { select: { assignedCustomers: true } } }, orderBy: { name: "asc" } }),
    portfolio({}),
  ]);
  const collected = await prisma.payment.groupBy({
    by: ["collectedById"], where: { status: "CONFIRMED", paidOn: { gte: from, lt: to } }, _sum: { amountPaise: true }, _count: true,
  });
  return collectors.map((c) => {
    const mine = book.filter((b) => b.loan.collectorId === c.id);
    const duePaise = mine.reduce((s, b) => s + b.loan.instalments.filter((i) => i.dueDate >= from && i.dueDate < to).reduce((a, i) => a + i.amountPaise, 0), 0);
    const col = collected.find((x) => x.collectedById === c.id);
    const collectedPaise = col?._sum.amountPaise ?? 0;
    return {
      id: c.id, name: c.name, status: c.status, customers: c._count.assignedCustomers, activeLoans: mine.length,
      overdueLoans: mine.filter((b) => b.ledger.overduePaise > 0).length,
      overduePaise: mine.reduce((s, b) => s + b.ledger.overduePaise, 0),
      duePaise, collectedPaise, payments: col?._count ?? 0,
      efficiencyPct: duePaise > 0 ? Math.round((collectedPaise / duePaise) * 100) : null,
    };
  });
}
