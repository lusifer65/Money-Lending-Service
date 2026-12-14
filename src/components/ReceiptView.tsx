import type { SessionUser } from "@/lib/auth-types";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/constants";
import { fmtDate, fmtDateTime, inr } from "@/lib/money";
import { getReceipt } from "@/lib/services/payments";
import { pageData } from "@/lib/auth";
import { PrintButton } from "./PrintButton";
import { PaymentStatusBadge, Row } from "./ui";
import { L, T } from "./T";
import { Icon } from "./Icon";

export async function ReceiptView({ user, paymentId }: { user: SessionUser; paymentId: string }) {
  const r = await pageData(getReceipt(user, paymentId));
  return (
    <div className="mx-auto max-w-md">
      <div className="card overflow-hidden !p-0">
        <div className={`px-5 pt-6 pb-5 text-center ${r.status === "CONFIRMED" ? "bg-gradient-to-b from-brand-50 to-white" : "bg-gradient-to-b from-amber-50 to-white"}`}>
          <span className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full ${r.status === "CONFIRMED" ? "bg-brand-100 text-brand-700" : "bg-amber-100 text-amber-700"}`}>
            <Icon name={r.status === "CONFIRMED" ? "checkCircle" : "clock"} className="h-7 w-7" />
          </span>
          <div className="text-sm font-medium text-zinc-500"><T en="Payment Receipt" hi="भुगतान रसीद" /></div>
          <div className="mt-1 text-3xl font-bold tabular-nums tracking-tight">{inr(r.amountPaise)}</div>
          <div className="mt-1 font-mono text-xs text-zinc-500">{r.receiptNo}</div>
          <div className="mt-2"><PaymentStatusBadge status={r.status} /></div>
        </div>
        <div className="border-t border-dashed border-zinc-200 px-5 py-2">
        <dl>
          <Row k={<T en="Customer" hi="ग्राहक" />} v={`${r.loan.customer.name} (${r.loan.customer.customerNo})`} />
          <Row k={<T en="Loan" hi="लोन" />} v={r.loan.loanNo} />
          <Row k={<T en="Payment date" hi="तिथि" />} v={fmtDate(r.paidOn)} />
          <Row k={<T en="Mode" hi="माध्यम" />} v={<L text={PAYMENT_METHOD_LABELS[r.method as PaymentMethod] ?? r.method} />} />
          {r.referenceNo && <Row k={<T en="Reference" hi="संदर्भ" />} v={r.referenceNo} />}
          {r.bookReceiptNo && <Row k={<T en="Receipt book no." hi="रसीद बुक नंबर" />} v={r.bookReceiptNo} />}
          {r.companyAccount && <Row k={<T en="Received in" hi="प्राप्त खाता" />} v={`${r.companyAccount.label} (${r.companyAccount.accountMasked})`} />}
          <Row k={<T en="Collected by" hi="द्वारा" />} v={r.source === "CUSTOMER" ? <T en="Customer upload" hi="ग्राहक द्वारा" /> : r.collectedBy?.name ?? "—"} />
          {r.balanceAfterPaise != null && <Row k={<T en="Balance after payment" hi="शेष बकाया" />} v={<b>{inr(r.balanceAfterPaise)}</b>} />}
          <Row k={<T en="Recorded at" hi="दर्ज समय" />} v={fmtDateTime(r.createdAt)} />
        </dl>
        </div>
        <div className="px-5 pb-5">
        {r.status === "PENDING" && <p className="mt-1 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800"><T en="Pending verification — not yet counted in balance." hi="सत्यापन बाकी।" /></p>}
        <p className="mt-4 text-center text-xs text-zinc-500"><T en="This is a system-generated receipt." hi="यह कंप्यूटर जनित रसीद है।" /></p>
        </div>
      </div>
      <div className="no-print mt-3 text-center"><PrintButton /></div>
    </div>
  );
}
