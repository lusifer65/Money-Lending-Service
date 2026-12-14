// Pure ledger computation: allocates confirmed payments to instalments oldest-first.

export interface LedgerInstalment { seq: number; dueDate: Date; amountPaise: number }
export interface LedgerPayment { amountPaise: number; paidOn: Date }

export type InstalmentState = "PAID" | "PARTIAL" | "DUE" | "OVERDUE" | "UPCOMING";

export interface Ledger {
  totalPayablePaise: number;
  paidPaise: number;
  outstandingPaise: number;
  dueTillTodayPaise: number;
  arrearsPaise: number; // due so far but unpaid
  overduePaise: number; // unpaid beyond the grace period
  daysOverdue: number;
  nextDue: { seq: number; dueDate: Date; remainingPaise: number } | null;
  rows: (LedgerInstalment & { paidPaise: number; state: InstalmentState })[];
}

const DAY = 86_400_000;

export function computeLedger(
  totalPayablePaise: number,
  instalments: LedgerInstalment[],
  payments: LedgerPayment[],
  asOf: Date,
  graceDays: number,
): Ledger {
  const sorted = [...instalments].sort((a, b) => a.seq - b.seq);
  const paidPaise = payments.reduce((s, p) => s + p.amountPaise, 0);
  let pool = paidPaise;
  const graceCutoff = asOf.getTime() - graceDays * DAY;
  let dueTillTodayPaise = 0;
  let overdueDuePaise = 0;
  let oldestUnpaidDue: Date | null = null;
  let nextDue: Ledger["nextDue"] = null;

  const rows = sorted.map((ins) => {
    const alloc = Math.min(pool, ins.amountPaise);
    pool -= alloc;
    const isDue = ins.dueDate.getTime() <= asOf.getTime();
    if (isDue) dueTillTodayPaise += ins.amountPaise;
    if (ins.dueDate.getTime() <= graceCutoff) overdueDuePaise += ins.amountPaise;
    let state: InstalmentState;
    if (alloc >= ins.amountPaise) state = "PAID";
    else {
      if (!oldestUnpaidDue && isDue) oldestUnpaidDue = ins.dueDate;
      if (!nextDue) nextDue = { seq: ins.seq, dueDate: ins.dueDate, remainingPaise: ins.amountPaise - alloc };
      if (ins.dueDate.getTime() <= graceCutoff) state = "OVERDUE";
      else if (isDue) state = alloc > 0 ? "PARTIAL" : "DUE";
      else state = alloc > 0 ? "PARTIAL" : "UPCOMING";
    }
    return { ...ins, paidPaise: alloc, state };
  });

  const overduePaise = Math.max(0, overdueDuePaise - paidPaise);
  const od = oldestUnpaidDue as Date | null;
  return {
    totalPayablePaise,
    paidPaise,
    outstandingPaise: Math.max(0, totalPayablePaise - paidPaise),
    dueTillTodayPaise,
    arrearsPaise: Math.max(0, dueTillTodayPaise - paidPaise),
    overduePaise,
    daysOverdue: overduePaise > 0 && od ? Math.floor((asOf.getTime() - od.getTime()) / DAY) : 0,
    nextDue,
    rows,
  };
}
