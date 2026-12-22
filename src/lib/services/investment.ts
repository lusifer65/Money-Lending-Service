import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { forbidden } from "../errors";
import type { SessionUser } from "../auth-types";

type Db = Prisma.TransactionClient | typeof prisma;

/** Money collected from customers that has not yet been given out again as another loan. */
export async function availableFromCollections(db: Db = prisma): Promise<number> {
  const [collected, reused] = await Promise.all([
    db.payment.aggregate({ where: { status: "CONFIRMED" }, _sum: { amountPaise: true } }),
    db.loan.aggregate({ where: { disbursedAt: { not: null } }, _sum: { fromCollectionsPaise: true } }),
  ]);
  return Math.max(0, (collected._sum.amountPaise ?? 0) - (reused._sum.fromCollectionsPaise ?? 0));
}

/**
 * Admin's money picture, derived from disbursed loans and confirmed payments (nothing is stored):
 * - own money = amount handed over − the part taken from collections;
 * - earned = processing fee (kept when the money was given) + the interest share of every payment received;
 * - commission paid to collectors is taken off the earnings;
 * - loss = principal not recovered on written-off loans.
 */
export async function investmentSummary(user: SessionUser) {
  if (user.role !== "ADMIN") throw forbidden();
  const [loans, availablePaise] = await Promise.all([
    prisma.loan.findMany({
      where: { disbursedAt: { not: null } },
      select: {
        id: true, loanNo: true, status: true, disbursedAt: true, disbursedAmountPaise: true, fromCollectionsPaise: true, commissionPaise: true,
        principalPaise: true, processingFeePaise: true, totalInterestPaise: true, totalPayablePaise: true,
        customer: { select: { name: true } },
        payments: { where: { status: "CONFIRMED" }, select: { amountPaise: true } },
      },
      orderBy: [{ disbursedAt: "desc" }, { createdAt: "desc" }],
    }),
    availableFromCollections(),
  ]);
  const t = { givenPaise: 0, ownPaise: 0, reusedPaise: 0, collectedPaise: 0, feePaise: 0, interestPaise: 0, interestToComePaise: 0, commissionPaise: 0, lossPaise: 0 };
  const rows = loans.map((l) => {
    const givenPaise = l.disbursedAmountPaise ?? 0;
    const reusedPaise = l.fromCollectionsPaise ?? 0;
    const collectedPaise = l.payments.reduce((s, p) => s + p.amountPaise, 0);
    const interest = l.totalInterestPaise ?? 0, total = l.totalPayablePaise ?? 0, feePaise = l.processingFeePaise ?? 0;
    const interestPaise = total > 0 ? Math.round((collectedPaise * interest) / total) : 0;
    t.givenPaise += givenPaise;
    t.reusedPaise += reusedPaise;
    t.ownPaise += givenPaise - reusedPaise;
    t.collectedPaise += collectedPaise;
    t.feePaise += feePaise;
    t.interestPaise += interestPaise;
    t.commissionPaise += l.commissionPaise;
    if (l.status === "WRITTEN_OFF") t.lossPaise += Math.max(0, (l.principalPaise ?? 0) - (collectedPaise - interestPaise));
    else t.interestToComePaise += Math.max(0, interest - interestPaise);
    return {
      id: l.id, loanNo: l.loanNo, status: l.status, customerName: l.customer.name, givenOn: l.disbursedAt,
      givenPaise, reusedPaise, ownPaise: givenPaise - reusedPaise, collectedPaise, commissionPaise: l.commissionPaise, earnedPaise: feePaise + interestPaise - l.commissionPaise,
    };
  });
  return { ...t, earnedPaise: t.feePaise + t.interestPaise - t.commissionPaise, availablePaise, rows };
}
