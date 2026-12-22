import Link from "next/link";
import type { Ledger } from "@/lib/ledger";
import { fmtDate, inr } from "@/lib/money";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/constants";
import { FrequencyText } from "./FrequencyText";
import { Badge, Empty, PaymentStatusBadge, Progress, Row, Section, TableWrap } from "./ui";
import { L, T } from "./T";

export function LedgerStats({ ledger, instalmentPaise }: { ledger: Ledger; instalmentPaise: number | null }) {
  const late = ledger.overduePaise > 0;
  const cell = (en: string, hi: string, value: React.ReactNode, cls = "text-zinc-900") => (
    <div className="rounded-xl bg-zinc-50 px-3 py-2.5">
      <div className="text-[11px] font-medium text-zinc-500"><T en={en} hi={hi} /></div>
      <div className={`mt-0.5 font-bold tabular-nums ${cls}`}>{value}</div>
    </div>
  );
  return (
    <div className="card mb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-zinc-500"><T en="Outstanding balance" hi="बकाया शेष" /></div>
          <div className="text-3xl font-bold tabular-nums tracking-tight">{inr(ledger.outstandingPaise)}</div>
        </div>
        <div className="text-right text-sm text-zinc-500">
          <b className="text-brand-700">{inr(ledger.paidPaise)}</b> <T en="paid of" hi="जमा, कुल" /> {inr(ledger.totalPayablePaise)}
        </div>
      </div>
      <div className="mt-3"><Progress value={ledger.paidPaise} max={ledger.totalPayablePaise} tone={late ? "red" : "brand"} /></div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cell("Instalment", "किस्त", inr(instalmentPaise))}
        {cell("Due now", "अभी देय", inr(ledger.arrearsPaise), ledger.arrearsPaise > 0 ? "text-amber-700" : undefined)}
        {cell("Overdue", "अतिदेय", late ? <>{inr(ledger.overduePaise)} <span className="text-xs font-medium">· {ledger.daysOverdue} <T en="days" hi="दिन" /></span></> : inr(0), late ? "text-red-700" : undefined)}
        {cell("Total payable", "कुल देय", inr(ledger.totalPayablePaise))}
      </div>
    </div>
  );
}

export function TermsCard({ loan, showApr = true }: { showApr?: boolean; loan: {
  principalPaise: number | null; interestRateBps: number | null; processingFeePaise: number | null;
  frequency: string | null; termDays?: number | null; instalmentCount: number | null; instalmentPaise: number | null; totalInterestPaise: number | null;
  totalPayablePaise: number | null; aprBps: number | null; skipSundays: boolean; disbursedAt: Date | null; disbursedAmountPaise: number | null; firstDueDate: Date | null;
} }) {
  if (loan.principalPaise == null) return null;
  return (
    <Section en="Loan terms" hi="लोन की शर्तें">
      <dl>
        <Row k={<b>{loan.disbursedAt ? <T en="Amount received" hi="मिली राशि" /> : <T en="Amount to be received" hi="मिलने वाली राशि" />}</b>} v={<b>{inr(loan.disbursedAmountPaise ?? loan.principalPaise - (loan.processingFeePaise ?? 0))}</b>} />
        <Row k={<T en="Amount sanctioned" hi="स्वीकृत राशि" />} v={inr(loan.principalPaise)} />
        <Row k={<T en="Processing fee (deducted)" hi="प्रोसेसिंग फीस (काटी गई)" />} v={`− ${inr(loan.processingFeePaise ?? 0)}`} />
        <Row k={<T en="Interest (flat, full term)" hi="ब्याज" />} v={`${inr(loan.totalInterestPaise)} (${((loan.interestRateBps ?? 0) / 100).toFixed(2)}%)`} />
        {showApr && <Row k={<T en="Effective annual rate (APR)" hi="प्रभावी वार्षिक दर (APR)" />} v={`${((loan.aprBps ?? 0) / 100).toFixed(2)}%`} />}
        <Row k={<T en="Total repayment" hi="कुल चुकौती" />} v={<b>{inr(loan.totalPayablePaise)}</b>} />
        {loan.frequency === "ONE_TIME"
          ? <Row k={<T en="Repayment" hi="वापसी" />} v={<><FrequencyText frequency={loan.frequency} /> · {inr(loan.instalmentPaise)}{!loan.firstDueDate && loan.termDays ? <> · <T en={`after ${loan.termDays} days`} hi={`${loan.termDays} दिन बाद`} /></> : null}</>} />
          : <Row k={<T en="Instalments" hi="किस्तें" />} v={<>{loan.instalmentCount} × {inr(loan.instalmentPaise)} <FrequencyText frequency={loan.frequency} days={loan.termDays} lower />{loan.skipSundays && <> (<T en="no Sundays" hi="रविवार छोड़कर" />)</>}</>} />}
        {loan.disbursedAt && <Row k={<T en="Disbursed" hi="जारी" />} v={<>{inr(loan.disbursedAmountPaise)} · {fmtDate(loan.disbursedAt)}</>} />}
        {loan.firstDueDate && <Row k={loan.frequency === "ONE_TIME" ? <T en="Repay by" hi="वापसी की तिथि" /> : <T en="First due date" hi="पहली किस्त" />} v={fmtDate(loan.firstDueDate)} />}
      </dl>
    </Section>
  );
}

const STATE_BADGE: Record<string, { tone: string; label: string }> = {
  PAID: { tone: "green", label: "Paid / जमा" },
  PARTIAL: { tone: "amber", label: "Partial / आंशिक" },
  DUE: { tone: "blue", label: "Due / देय" },
  OVERDUE: { tone: "red", label: "Overdue / अतिदेय" },
  UPCOMING: { tone: "gray", label: "Upcoming / आगामी" },
};

export function ScheduleTable({ ledger }: { ledger: Ledger }) {
  if (!ledger.rows.length) return <Empty en="Schedule is created at disbursement" hi="भुगतान के बाद शेड्यूल बनेगा" />;
  return (
    <details>
      <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-brand-700 [&::-webkit-details-marker]:hidden"><T en={`Show all ${ledger.rows.length} instalments`} hi={`सभी ${ledger.rows.length} किस्तें देखें`} /></summary>
      <TableWrap>
        <thead><tr><th>#</th><th><T en="Due date" hi="तिथि" /></th><th><T en="Amount" hi="राशि" /></th><th><T en="Paid" hi="जमा" /></th><th><T en="Status" hi="स्थिति" /></th></tr></thead>
        <tbody>
          {ledger.rows.map((r) => (
            <tr key={r.seq}><td>{r.seq}</td><td>{fmtDate(r.dueDate)}</td><td>{inr(r.amountPaise)}</td><td>{inr(r.paidPaise)}</td><td><Badge tone={STATE_BADGE[r.state].tone}><L text={STATE_BADGE[r.state].label} /></Badge></td></tr>
          ))}
        </tbody>
      </TableWrap>
    </details>
  );
}

export function PaymentsTable({ payments, receiptBase, actions }: {
  payments: { id: string; receiptNo: string; amountPaise: number; paidOn: Date; method: string; referenceNo: string | null; status: string; source: string; collectedBy: { name: string } | null }[];
  receiptBase: string;
  actions?: (p: { id: string; status: string; paidOn: Date }) => React.ReactNode;
}) {
  if (!payments.length) return <Empty en="No payments yet" hi="अभी कोई भुगतान नहीं" />;
  return (
    <TableWrap>
      <thead><tr><th><T en="Date" hi="तिथि" /></th><th><T en="Amount" hi="राशि" /></th><th><T en="Mode" hi="माध्यम" /></th><th><T en="Status" hi="स्थिति" /></th><th><T en="Receipt" hi="रसीद" /></th><th><T en="By" hi="द्वारा" /></th>{actions && <th />}</tr></thead>
      <tbody>
        {payments.map((p) => (
          <tr key={p.id}>
            <td>{fmtDate(p.paidOn)}</td>
            <td className="font-medium">{inr(p.amountPaise)}</td>
            <td><L text={PAYMENT_METHOD_LABELS[p.method as PaymentMethod] ?? p.method} />{p.referenceNo && <div className="text-xs text-zinc-500">{p.referenceNo}</div>}</td>
            <td><PaymentStatusBadge status={p.status} /></td>
            <td><Link className="link" href={`${receiptBase}/${p.id}`}>{p.receiptNo}</Link></td>
            <td className="text-xs">{p.source === "CUSTOMER" ? <T en="Customer upload" hi="ग्राहक द्वारा" /> : p.collectedBy?.name ?? "—"}</td>
            {actions && <td>{actions(p)}</td>}
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}
