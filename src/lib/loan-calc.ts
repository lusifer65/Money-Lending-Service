// Pure, deterministic loan maths (no I/O). All amounts in paise.
import type { Frequency } from "./constants";

export interface TermsInput {
  principalPaise: number; // amount given to the customer
  totalInterestPaise: number; // amount to collect − amount given
  processingFeePaise: number; // deducted from the amount handed over at disbursement
  instalmentCount: number;
  frequency: Frequency;
  skipSundays: boolean;
  termDays?: number | null; // ONE_TIME: days to the single repayment · CUSTOM: days between instalments
}

export interface ComputedTerms {
  totalInterestPaise: number;
  totalPayablePaise: number;
  instalmentPaise: number; // regular instalment; the last one absorbs rounding
  lastInstalmentPaise: number;
}

/** Flat interest for the whole term, as basis points of principal (for disclosure only). */
export function flatRateBps(principalPaise: number, totalInterestPaise: number): number {
  return principalPaise > 0 ? Math.round((totalInterestPaise * 10_000) / principalPaise) : 0;
}

export function computeTerms(t: TermsInput): ComputedTerms {
  const totalInterestPaise = t.totalInterestPaise;
  const totalPayablePaise = t.principalPaise + totalInterestPaise;
  const instalmentPaise = Math.floor(totalPayablePaise / t.instalmentCount);
  const lastInstalmentPaise = totalPayablePaise - instalmentPaise * (t.instalmentCount - 1);
  return { totalInterestPaise, totalPayablePaise, instalmentPaise, lastInstalmentPaise };
}

const DAY = 86_400_000;

/** Days between disbursement and the first instalment, and between instalments. */
export function periodDays(frequency: Frequency, termDays?: number | null): number {
  return frequency === "DAILY" ? 1 : frequency === "WEEKLY" ? 7 : Math.max(1, termDays ?? 30);
}

/** Due dates (IST midnight) starting at firstDue. */
export function buildDueDates(firstDue: Date, count: number, frequency: Frequency, skipSundays: boolean, termDays?: number | null): Date[] {
  const dates: Date[] = [];
  let d = new Date(firstDue);
  const isSundayIST = (x: Date) => new Date(x.getTime() + 5.5 * 3600_000).getUTCDay() === 0;
  if (frequency === "ONE_TIME") return [new Date(d)]; // the whole amount on one date
  const step = periodDays(frequency, termDays) * DAY;
  while (dates.length < count) {
    if (!(frequency === "DAILY" && skipSundays && isSundayIST(d))) dates.push(new Date(d));
    d = new Date(d.getTime() + step);
  }
  return dates;
}

export function buildSchedule(terms: TermsInput, firstDue: Date) {
  const c = computeTerms(terms);
  return buildDueDates(firstDue, terms.instalmentCount, terms.frequency, terms.skipSundays, terms.termDays).map((dueDate, i) => ({
    seq: i + 1,
    dueDate,
    amountPaise: i === terms.instalmentCount - 1 ? c.lastInstalmentPaise : c.instalmentPaise,
  }));
}

/**
 * Effective annual percentage rate (IRR-based, incl. processing fee) in basis points,
 * for transparent disclosure. Assumes disbursal at day 0 and first instalment after one period.
 */
export function computeAprBps(terms: TermsInput): number {
  const { totalPayablePaise } = computeTerms(terms);
  const net = terms.principalPaise - terms.processingFeePaise;
  if (net <= 0 || totalPayablePaise <= net) return 0;
  const sched = buildSchedule(terms, new Date(Date.UTC(2025, 0, 1)));
  const start = Date.UTC(2025, 0, 1) - periodDays(terms.frequency, terms.termDays) * DAY;
  const flows = sched.map((s) => ({ days: (s.dueDate.getTime() - start) / DAY, amt: s.amountPaise }));
  const pv = (r: number) => flows.reduce((acc, f) => acc + f.amt / Math.pow(1 + r, f.days), 0);
  let lo = 0, hi = 0.05; // daily rate bounds (5%/day is far beyond any sane loan)
  if (pv(hi) > net) return 99_999;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > net) lo = mid; else hi = mid;
  }
  const annual = Math.pow(1 + lo, 365) - 1;
  return Math.min(99_999, Math.round(annual * 10_000));
}
