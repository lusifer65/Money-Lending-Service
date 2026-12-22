import Link from "next/link";
import { FrequencyText } from "@/components/FrequencyText";
import { fullAddress } from "@/lib/address";
import { requirePageActor, pageData } from "@/lib/auth";
import { fmtDate, inr } from "@/lib/money";
import { getCustomer } from "@/lib/services/customers";
import { getLoanDetail, listLoans } from "@/lib/services/loans";
import { Empty, Notice, PageTitle, Row, Section, StatusBadge } from "@/components/ui";
import { LoginSecurity } from "@/components/forms/LoginSecurity";
import { googleEnabled } from "@/lib/google";
import { myLoginInfo } from "@/lib/services/auth";
import { listUploadRequests } from "@/lib/services/upload-requests";
import { requestLabel } from "@/lib/upload-request-label";
import { RequestsPopup } from "@/components/RequestsPopup";
import { Icon } from "@/components/Icon";
import { T } from "@/components/T";

const GOOGLE_NOTICE: Record<string, { tone: "success" | "warn"; en: string; hi: string }> = {
  linked: { tone: "success", en: "Google connected. Next time you can tap “Continue with Google”.", hi: "Google जुड़ गया। अगली बार “Google से जारी रखें” दबाएं।" },
  taken: { tone: "warn", en: "That Google account is already connected to another customer.", hi: "यह Google खाता किसी और ग्राहक से जुड़ा है।" },
  unavailable: { tone: "warn", en: "Google sign-in isn't available right now.", hi: "Google लॉगिन अभी उपलब्ध नहीं है।" },
};

export default async function CustomerHome({ searchParams }: { searchParams: Promise<{ google?: string; sent?: string }> }) {
  const { user } = await requirePageActor(["CUSTOMER"]);
  const { google, sent } = await searchParams;
  const googleNote = google ? GOOGLE_NOTICE[google] : undefined;
  const [me, loans, login, requests] = await Promise.all([pageData(getCustomer(user, user.customerId ?? "")), listLoans(user), myLoginInfo(user.id), listUploadRequests(user)]);
  const asked = requests.map((r) => ({ id: r.id, ...requestLabel(r), message: r.message }));
  const current = loans.find((l) => ["DISBURSED", "ACTIVE", "OVERDUE"].includes(l.status)) ?? loans[0];
  const detail = current ? await getLoanDetail(user, current.id) : null;
  const profile = (
    <Section en="My profile" hi="मेरी प्रोफ़ाइल">
      <dl>
        <Row k={<T en="Mobile" hi="मोबाइल" />} v={me.mobile ?? "—"} />
        <Row k={<T en="Address" hi="पता" />} v={fullAddress(me)} />
        {"bankAccountMasked" in me && <Row k={<T en="Bank account" hi="बैंक खाता" />} v={<span className="font-mono">{me.bankAccountMasked}</span>} />}
        {"aadhaarMasked" in me && <Row k={<T en="Aadhaar" hi="आधार" />} v={<span className="font-mono">{me.aadhaarMasked}</span>} />}
        <Row k={<T en="Your collector" hi="आपके कलेक्टर" />} v={me.collector.name} />
      </dl>
      <p className="mt-3 text-xs text-zinc-500"><T en="To correct your details, raise a request in Help." hi="विवरण सुधार हेतु सहायता में अनुरोध करें।" /></p>
    </Section>
  );
  return (
    <>
      <PageTitle en={`Namaste, ${me.name}`} hi={`नमस्ते, ${me.name}`} sub={<span><T en="Customer ID" hi="ग्राहक आईडी" />: <span className="font-mono">{me.customerNo}</span></span>} />
      <RequestsPopup requests={asked} />
      {sent && <Notice tone="success"><T en="Uploaded. Our staff will check it." hi="अपलोड हो गया। स्टाफ इसे जांचेगा।" /></Notice>}
      {/* Banner: what staff have asked this customer to upload */}
      {asked.length > 0 && (
        <div className="mb-4 rounded-2xl bg-amber-50 p-4 ring-1 ring-inset ring-amber-600/20">
          <div className="mb-2 flex items-center gap-2 font-semibold text-amber-900">
            <Icon name="upload" className="h-5 w-5" /><T en="Please upload" hi="कृपया अपलोड करें" />
            <span className="ml-auto rounded-full bg-amber-600 px-2 py-0.5 text-xs font-bold text-white">{asked.length}</span>
          </div>
          <ul className="space-y-2">
            {asked.map((r) => (
              <li key={r.id} className="flex items-center gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-amber-600/10">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium"><T en={r.en} hi={r.hi} /></div>
                  {r.message && <div className="truncate text-xs text-zinc-500">{r.message}</div>}
                </div>
                <Link href={`/customer/requests/${r.id}`} className="btn-primary min-h-9 px-3 text-xs"><T en="Upload" hi="अपलोड" /></Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!detail && <div className="card"><Empty icon="banknote" en="No approved loan yet" hi="अभी कोई स्वीकृत लोन नहीं" /></div>}
      {detail && (
        <>
          {detail.ledger.nextDue && (
            <div className={`mb-4 flex items-center gap-3 rounded-2xl p-4 ring-1 ring-inset ${detail.ledger.overduePaise > 0 ? "bg-red-50 ring-red-600/15" : "bg-white shadow-card ring-zinc-900/[0.06]"}`}>
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${detail.ledger.overduePaise > 0 ? "bg-red-100 text-red-600" : "bg-brand-50 text-brand-700"}`}><Icon name="calendar" /></span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-zinc-500">{detail.ledger.overduePaise > 0 ? <T en="Payment overdue" hi="भुगतान बाकी है" /> : <T en="Next payment" hi="अगली किस्त" />}</div>
                <div className="font-semibold">{fmtDate(detail.ledger.nextDue.dueDate)}</div>
              </div>
              <div className="text-xl font-bold tabular-nums">{inr(detail.ledger.nextDue.remainingPaise)}</div>
            </div>
          )}

          <div className="mb-6">
            <Link href={`/customer/loans/${detail.id}`} className="btn-primary w-full sm:w-auto"><Icon name="receipt" className="h-4 w-4" /><T en="Schedule, payments & receipts" hi="पूरा विवरण" /></Link>
          </div>
          {profile}
          {/* Your loan: accordion, closed until the customer opens it; the balance shows in the header. */}
          <details className="group card mb-6 !p-0">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 sm:px-5 [&::-webkit-details-marker]:hidden">
              <span className="flex-1 font-semibold"><T en="Your loan" hi="आपका लोन" /></span>
              <span className="text-xs text-zinc-500"><T en="Balance" hi="बकाया" /></span>
              <span className="text-sm font-bold tabular-nums">{inr(detail.ledger.outstandingPaise)}</span>
              <Icon name="chevronDown" className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t border-zinc-100 px-4 pb-2 sm:px-5">
            <dl>
              <Row k={<T en="Loan" hi="लोन" />} v={<span className="inline-flex items-center gap-2">{detail.loanNo} <StatusBadge status={detail.status} /></span>} />
              <Row k={<b><T en="Balance to pay" hi="बकाया राशि" /></b>} v={<b className="text-base">{inr(detail.ledger.outstandingPaise)}</b>} />
              <Row k={<T en="Paid so far" hi="अब तक जमा" />} v={<span className="text-brand-700">{inr(detail.ledger.paidPaise)}</span>} />
              {/* Cash actually received first; the fee is shown as a deduction, not hidden in the sanctioned amount. */}
              <Row k={<b><T en="Amount you receive" hi="आपको मिलने वाली राशि" /></b>} v={<b>{inr(detail.disbursedAmountPaise ?? (detail.principalPaise ?? 0) - (detail.processingFeePaise ?? 0))}</b>} />
              <Row k={<T en="Amount sanctioned" hi="स्वीकृत राशि" />} v={inr(detail.principalPaise)} />
              <Row k={<T en="Processing fee (deducted)" hi="प्रोसेसिंग फीस (काटी गई)" />} v={`− ${inr(detail.processingFeePaise ?? 0)}`} />
              <Row k={<T en="Total you repay" hi="कुल चुकाना है" />} v={inr(detail.totalPayablePaise)} />
              <Row k={<T en="Instalment" hi="किस्त" />} v={<>{inr(detail.instalmentPaise)} <FrequencyText frequency={detail.frequency} days={detail.termDays} lower /></>} />
              {detail.firstDueDate && <Row k={detail.frequency === "ONE_TIME" ? <T en="Repay by" hi="वापसी की तारीख" /> : <T en="First due date" hi="पहली किस्त की तारीख" />} v={fmtDate(detail.firstDueDate)} />}
            </dl>
            </div>
          </details>
        </>
      )}
      {!detail && profile}
      <div id="security" className="scroll-mt-20">
        {googleNote && <Notice tone={googleNote.tone}><T en={googleNote.en} hi={googleNote.hi} /></Notice>}
        <Section en="Login & security" hi="लॉगिन और सुरक्षा">
          <LoginSecurity googleEnabled={googleEnabled()} googleLinked={login.googleLinked} googleEmail={login.googleEmail} />
        </Section>
      </div>
    </>
  );
}
