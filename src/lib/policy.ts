// Loan product policy: the single place for product limits. Enforced on the server for collector
// proposals AND admin approvals; the forms read the same values to guide input.
// Change limits here (code review + deploy), not ad hoc in a form.
import { computeAprBps, computeTerms, type TermsInput } from "./loan-calc";
import type { Frequency } from "./constants";

export const LOAN_POLICY = {
  /** Amount given to the customer (paise). */
  amount: { minPaise: 50_000, maxPaise: 100_000_000 }, // ₹500 – ₹10,00,000
  /** Number of instalments by frequency. */
  tenure: { DAILY: { min: 1, max: 365 }, WEEKLY: { min: 1, max: 52 }, ONE_TIME: { min: 1, max: 1 } } as Record<Frequency, { min: number; max: number }>,
  /** One-time loans: repay the whole amount this many days after disbursement. */
  oneTimeDays: { min: 1, max: 365 },
  /** Processing fee as basis points of the amount given (100 bps = 1%). Deducted at disbursement. */
  processingFee: { defaultBps: 100, minBps: 50, maxBps: 200 }, // default 1%, may go down to 0.5% or up to 2%
  /** Flat interest for the whole term, as bps of amount given. 10,000 = 100% (collect at most 2× the amount). */
  flatInterest: { maxBps: 10_000 },
  /** Effective annual rate cap (bps, includes the fee). null = no cap. Set this to your board-approved limit. */
  maxAprBps: null as number | null,
  /** Smallest instalment allowed (paise). */
  minInstalmentPaise: 100,
} as const;

/** Fee limits in paise for an amount (integer paise; shared by forms and server). */
export function processingFeeBounds(givenPaise: number) {
  const f = LOAN_POLICY.processingFee;
  return {
    defaultPaise: Math.round((givenPaise * f.defaultBps) / 10_000),
    minPaise: Math.ceil((givenPaise * f.minBps) / 10_000),
    maxPaise: Math.round((givenPaise * f.maxBps) / 10_000),
  };
}

const rupees = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export interface PolicyInput {
  givenPaise: number;
  collectPaise: number;
  feePaise: number;
  instalments: number;
  frequency: Frequency;
  skipSundays: boolean;
  termDays?: number | null; // ONE_TIME only
}

/** Returns policy violations as "English / हिंदी" messages (empty = within policy). */
export function policyViolations(i: PolicyInput): string[] {
  const p = LOAN_POLICY;
  const out: string[] = [];
  if (i.givenPaise < p.amount.minPaise || i.givenPaise > p.amount.maxPaise) {
    out.push(`Amount must be between ${rupees(p.amount.minPaise)} and ${rupees(p.amount.maxPaise)} / राशि ${rupees(p.amount.minPaise)} से ${rupees(p.amount.maxPaise)} के बीच हो`);
  }
  if (i.frequency === "ONE_TIME") {
    const d = p.oneTimeDays;
    if (!Number.isInteger(i.termDays) || (i.termDays ?? 0) < d.min || (i.termDays ?? 0) > d.max) {
      out.push(`Repay-after days must be ${d.min}–${d.max} / वापसी के दिन ${d.min}–${d.max} हों`);
    }
  } else {
    const t = p.tenure[i.frequency];
    if (!Number.isInteger(i.instalments) || i.instalments < t.min || i.instalments > t.max) {
      out.push(`Number of instalments must be ${t.min}–${t.max} / किस्तें ${t.min}–${t.max} हों`);
    }
  }
  if (i.collectPaise < i.givenPaise) {
    out.push("Amount to collect cannot be less than amount given / वसूली राशि दी गई राशि से कम नहीं हो सकती");
  } else if ((i.collectPaise - i.givenPaise) * 10_000 > i.givenPaise * p.flatInterest.maxBps) {
    out.push(`Interest cannot exceed ${p.flatInterest.maxBps / 100}% of amount given / ब्याज दी गई राशि के ${p.flatInterest.maxBps / 100}% से अधिक नहीं`);
  }
  const fee = processingFeeBounds(i.givenPaise);
  if (i.feePaise < fee.minPaise || i.feePaise > fee.maxPaise) {
    out.push(`Processing fee must be between ${rupees(fee.minPaise)} (${p.processingFee.minBps / 100}%) and ${rupees(fee.maxPaise)} (${p.processingFee.maxBps / 100}%) / प्रोसेसिंग फीस ${p.processingFee.minBps / 100}% से ${p.processingFee.maxBps / 100}% के बीच हो`);
  }
  if (out.length) return out;
  const terms = toTerms(i);
  if (computeTerms(terms).instalmentPaise < p.minInstalmentPaise) out.push("Instalment is too small / किस्त बहुत छोटी है");
  if (p.maxAprBps != null && computeAprBps(terms) > p.maxAprBps) {
    out.push(`Effective annual rate exceeds the ${p.maxAprBps / 100}% limit / प्रभावी वार्षिक दर ${p.maxAprBps / 100}% सीमा से अधिक`);
  }
  return out;
}

export function toTerms(i: PolicyInput): TermsInput {
  return {
    principalPaise: i.givenPaise, totalInterestPaise: i.collectPaise - i.givenPaise, processingFeePaise: i.feePaise,
    instalmentCount: i.frequency === "ONE_TIME" ? 1 : i.instalments, frequency: i.frequency,
    skipSundays: i.frequency === "DAILY" && i.skipSundays, termDays: i.frequency === "ONE_TIME" ? i.termDays ?? null : null,
  };
}
