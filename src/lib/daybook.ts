// Pure day-by-day view of a loan: for each IST day, what fell due, what came in, and what is left.
// Derived from instalments + confirmed payments (+ "not received" notes); nothing here is stored.

import { istDateKey } from "./money";

export type DayState =
  | "RECEIVED" // money came in and covers that day's dues
  | "PARTIAL" // some money came in, dues still left
  | "NOT_RECEIVED" // staff noted no money that day
  | "NO_PAYMENT" // past day with dues, nothing received, no note
  | "PENDING" // today, nothing received or noted yet
  | "ADVANCE" // nothing received but already covered by earlier payments
  | "NO_DUE"; // nothing due that day (e.g. Sunday off) and nothing received

export interface DayRow {
  key: string; // YYYY-MM-DD (IST)
  duePaise: number; // instalments falling due that day
  expectedPaise: number; // that day's dues + earlier unpaid dues, as of the start of the day
  receivedPaise: number; // confirmed payments dated that day
  pendingPaise: number; // dues so far still unpaid at the end of that day
  balancePaise: number; // total still to be repaid at the end of that day
  missed: { reason: string; note: string | null } | null;
  state: DayState;
}

export function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Every day from the first due date (or first payment) up to today, oldest first. */
export function dayBook(
  totalPayablePaise: number,
  instalments: { dueDate: Date; amountPaise: number }[],
  confirmedPayments: { amountPaise: number; paidOn: Date }[],
  missed: { day: Date; reason: string; note: string | null }[],
  todayKey: string = istDateKey(),
): DayRow[] {
  const due = new Map<string, number>();
  const got = new Map<string, number>();
  const notes = new Map<string, { reason: string; note: string | null }>();
  for (const i of instalments) { const k = istDateKey(i.dueDate); due.set(k, (due.get(k) ?? 0) + i.amountPaise); }
  for (const p of confirmedPayments) { const k = istDateKey(p.paidOn); got.set(k, (got.get(k) ?? 0) + p.amountPaise); }
  for (const m of missed) notes.set(istDateKey(m.day), { reason: m.reason, note: m.note });

  const keys = [...due.keys(), ...got.keys(), ...notes.keys()].filter((k) => k <= todayKey).sort();
  if (!keys.length) return [];
  const rows: DayRow[] = [];
  let cumDue = 0, cumPaid = 0;
  for (let k = keys[0]; k <= todayKey; k = addDays(k, 1)) {
    const d = due.get(k) ?? 0;
    const r = got.get(k) ?? 0;
    const paidBefore = cumPaid;
    cumDue += d;
    cumPaid += r;
    const pending = Math.max(0, cumDue - cumPaid);
    const owedToday = Math.max(0, cumDue - paidBefore); // what was expected on this day
    const m = notes.get(k) ?? null;
    let state: DayState;
    if (r > 0) state = pending > 0 ? "PARTIAL" : "RECEIVED";
    else if (m) state = "NOT_RECEIVED";
    else if (owedToday === 0) state = d > 0 ? "ADVANCE" : "NO_DUE";
    else if (k === todayKey) state = "PENDING";
    else state = d > 0 || pending > 0 ? "NO_PAYMENT" : "NO_DUE";
    // A day with nothing due and nothing owed from before is just a day off.
    if (r === 0 && !m && d === 0 && k !== todayKey) state = "NO_DUE";
    rows.push({ key: k, duePaise: d, expectedPaise: owedToday, receivedPaise: r, pendingPaise: pending, balancePaise: Math.max(0, totalPayablePaise - cumPaid), missed: m, state });
  }
  return rows;
}
