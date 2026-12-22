import Link from "next/link";
import type { SessionUser } from "@/lib/auth-types";
import { REPAYABLE_STATUSES, type Frequency, type LoanStatus } from "@/lib/constants";
import { fmtDate, fmtDateTime, inr, istDateKey } from "@/lib/money";
import { computeTerms, flatRateBps } from "@/lib/loan-calc";
import { getLoanDetail } from "@/lib/services/loans";
import { availableFromCollections } from "@/lib/services/investment";
import { loanDayBook } from "@/lib/services/collections";
import { DayBookTable } from "./DayBook";
import { TodayActions } from "./forms/TodayActions";
import { pageData } from "@/lib/auth";
import { listDocuments } from "@/lib/services/documents";
import { listCompanyAccounts } from "@/lib/services/admin";
import { DocumentList } from "./DocumentList";
import { AddLoanAttachment } from "./forms/LoanAttachments";
import { LedgerStats, PaymentsTable, ScheduleTable, TermsCard } from "./LoanSummary";
import { DecisionForm, DisburseForm, WriteOffForm } from "./forms/AdminLoanForms";
import { CommissionForm } from "./forms/CommissionForm";
import { SubmitApplicationButton } from "./forms/LoanApplicationForm";
import { ChangePaymentDate, ReviewPaymentButtons } from "./forms/PaymentForms";
import { Notice, PageTitle, Row, Section, StatusBadge } from "./ui";
import { RepayAmount } from "./RepayAmount";
import { FrequencyText } from "./FrequencyText";
import { T } from "./T";
import { Icon } from "./Icon";

export async function LoanDetailView({ user, loanId, base }: { user: SessionUser; loanId: string; base: "/admin" | "/collector" | "/customer" }) {
  const loan = await pageData(getLoanDetail(user, loanId));
  const isAdmin = user.role === "ADMIN";
  const isStaff = user.role !== "CUSTOMER";
  const canDecide = isAdmin && ["SUBMITTED", "KYC_PENDING"].includes(loan.status);
  const repayable = REPAYABLE_STATUSES.includes(loan.status as LoanStatus);
  const [days, loanDocs, kycDocs, accounts, availablePaise] = await Promise.all([
    loan.ledger.rows.length > 0 ? loanDayBook(user, loan.id) : Promise.resolve([]),
    listDocuments(user, { loanId: loan.id, paymentIds: loan.payments.map((p) => p.id) }),
    canDecide ? listDocuments(user, { customerId: loan.customerId }) : Promise.resolve([]),
    isAdmin && loan.status === "APPROVED" ? listCompanyAccounts(true) : Promise.resolve([]),
    canDecide || (isAdmin && loan.status === "APPROVED") ? availableFromCollections() : Promise.resolve(0),
  ]);
  const receiptBase = `${base}/receipts`;

  return (
    <>
      <PageTitle
        en={`Loan ${loan.loanNo}`}
        hi={`लोन ${loan.loanNo}`}
        sub={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={loan.status} />
          {isStaff ? <Link className="link" href={`${base}/customers/${loan.customer.id}`}>{loan.customer.name} ({loan.customer.customerNo})</Link> : null}
          {isStaff && <span className="text-zinc-500"><T en="Collector" hi="कलेक्टर" />: {loan.collector.name}</span>}</span>}
        action={
          isStaff && repayable ? <Link href={`${base}/collect/${loan.id}`} className="btn-primary"><Icon name="rupee" className="h-4 w-4" /><T en="Collect payment" hi="वसूली दर्ज करें" /></Link>
          : null
        }
      />

      {loan.status === "REJECTED" && <Notice tone="error"><T en="Rejected" hi="अस्वीकृत" />: {loan.decisionReason}</Notice>}
      {loan.status === "WRITTEN_OFF" && isStaff && <Notice tone="warn"><T en="Written off" hi="बट्टे खाते में" />: {loan.writeOffReason}</Notice>}
      {loan.status === "KYC_PENDING" && isAdmin && <Notice tone="warn"><T en="KYC is incomplete. You can still approve or reject this loan." hi="KYC अधूरा है। फिर भी आप लोन स्वीकृत या अस्वीकार कर सकते हैं।" /></Notice>}
      {loan.status === "KYC_PENDING" && !isAdmin && <Notice tone="warn"><T en="KYC documents are incomplete. Upload customer photo and Aadhaar (front and back), and record Aadhaar & bank account numbers." hi="KYC अधूरा है। ग्राहक फोटो और आधार (आगे-पीछे) अपलोड करें और आधार व बैंक खाता नंबर दर्ज करें।" /></Notice>}

      {loan.ledger.rows.length > 0 && <LedgerStats ledger={loan.ledger} instalmentPaise={loan.instalmentPaise} />}
      {loan.ledger.nextDue && repayable && (
        <Notice tone={loan.ledger.overduePaise > 0 ? "error" : "info"}>
          <T en="Next due" hi="अगली किस्त" />: <b>{inr(loan.ledger.nextDue.remainingPaise)}</b> · <T en="due on" hi="तिथि" /> {fmtDate(loan.ledger.nextDue.dueDate)}
          {loan.ledger.overduePaise > 0 && <> · <T en="Overdue" hi="अतिदेय" /> <b>{inr(loan.ledger.overduePaise)}</b> ({loan.ledger.daysOverdue} <T en="days" hi="दिन" />)</>}
        </Notice>
      )}

      {isStaff && repayable && days.length > 0 && (() => {
        const today = days[days.length - 1];
        return (
          <div className="card mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-zinc-500"><T en="Today" hi="आज" /> · <T en="due" hi="देय" /></div>
              <div className="text-xl font-bold tabular-nums">{inr(today.expectedPaise)}</div>
            </div>
            <TodayActions loanId={loan.id} loanLabel={`${loan.customer.name} · ${loan.loanNo}`} state={today.state} expectedPaise={today.expectedPaise}
              receivedPaise={today.receivedPaise} outstandingPaise={loan.ledger.outstandingPaise}
              instalmentPaise={loan.instalmentPaise} collectHref={`${base}/collect/${loan.id}`} />
          </div>
        );
      })()}

      {days.length > 0 && <Section en="Day-by-day: paid and remaining" hi="रोज़ का हिसाब: जमा और बाकी"><DayBookTable days={days} actions={isAdmin && repayable ? { loanId: loan.id, loanLabel: `${loan.customer.name} · ${loan.loanNo}`, outstandingPaise: loan.ledger.outstandingPaise, instalmentPaise: loan.instalmentPaise, collectHref: `${base}/collect/${loan.id}` } : undefined} /></Section>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          {isStaff && (
            <Section en="Application" hi="आवेदन">
              <dl>
                <Row k={<T en="Amount requested" hi="मांगी राशि" />} v={inr(loan.requestedAmountPaise)} />
                {loan.requestedTotalPaise != null && (() => {
                  const fee = loan.requestedProcessingFeePaise ?? 0;
                  const p = computeTerms({ principalPaise: loan.requestedAmountPaise, totalInterestPaise: loan.requestedTotalPaise - loan.requestedAmountPaise, processingFeePaise: fee, instalmentCount: loan.requestedInstalments ?? 1, frequency: loan.requestedFrequency as Frequency, skipSundays: loan.requestedSkipSundays });
                  return (
                    <>
                      <Row k={<T en="Amount to collect" hi="वसूली राशि" />} v={inr(loan.requestedTotalPaise)} />
                      <Row k={<T en="Interest" hi="ब्याज" />} v={`${inr(p.totalInterestPaise)} (${(flatRateBps(loan.requestedAmountPaise, p.totalInterestPaise) / 100).toFixed(2)}%)`} />
                      {loan.requestedInstalments != null && <Row k={<T en="Customer repays" hi="ग्राहक चुकाएगा" />} v={<RepayAmount instalmentPaise={p.instalmentPaise} lastInstalmentPaise={p.lastInstalmentPaise} frequency={loan.requestedFrequency as Frequency} termDays={loan.requestedTermDays} />} />}
                      <Row k={<T en="Processing fee" hi="प्रोसेसिंग फीस" />} v={inr(fee)} />
                      <Row k={<T en="Customer receives" hi="ग्राहक को मिलेगा" />} v={inr(loan.requestedAmountPaise - fee)} />
                    </>
                  );
                })()}
                <Row k={<T en="Repayment" hi="वापसी" />} v={<><FrequencyText frequency={loan.requestedFrequency} days={loan.requestedTermDays} />{(loan.requestedFrequency !== "CUSTOM" || loan.requestedInstalments != null) && " · "}{loan.requestedFrequency === "CUSTOM" ? loan.requestedInstalments != null && <>{loan.requestedInstalments} <T en="instalments" hi="किस्तें" /></> : loan.requestedFrequency === "ONE_TIME"
                  ? <>{loan.requestedTermDays} <T en="days" hi="दिन" /></>
                  : <>{loan.requestedInstalments} {loan.requestedFrequency === "WEEKLY" ? <T en="weeks" hi="हफ्ते" /> : <T en="days" hi="दिन" />}</>}{loan.requestedSkipSundays && <> · <T en="no Sundays" hi="रविवार छोड़कर" /></>}</>} />
                {loan.monthlyIncomePaise != null && <Row k={<T en="Monthly income" hi="मासिक आय" />} v={inr(loan.monthlyIncomePaise)} />}
                <Row k={<T en="Purpose" hi="उद्देश्य" />} v={loan.purpose} />
                <Row k={<T en="Created" hi="बनाया" />} v={fmtDateTime(loan.createdAt)} />
                {loan.submittedAt && <Row k={<T en="Submitted" hi="जमा" />} v={fmtDateTime(loan.submittedAt)} />}
                {loan.decidedAt && <Row k={<T en="Decision" hi="निर्णय" />} v={`${fmtDateTime(loan.decidedAt)}${loan.decisionReason ? ` — ${loan.decisionReason}` : ""}`} />}
              </dl>
              {(loan.status === "DRAFT" || (loan.status === "KYC_PENDING" && !isAdmin)) && <div className="mt-3"><SubmitApplicationButton loanId={loan.id} /></div>}
            </Section>
          )}
          <TermsCard loan={loan} showApr={isStaff} />
          {loan.disbursementRef && isStaff && (
            <Section en="Disbursement" hi="वितरण">
              <dl>
                {loan.disbursementParts.map((p) => (
                  <Row key={p.seq} k={<>{p.companyAccount.label} ({p.companyAccount.accountMasked})<span className="block text-xs text-zinc-500">{p.mode.replace("_", " ")} · {p.reference}</span></>} v={<b>{inr(p.amountPaise)}</b>} />
                ))}
                {loan.disbursementParts.length > 1 && <Row k={<T en="Total given" hi="कुल दिया" />} v={<b>{inr(loan.disbursedAmountPaise)}</b>} />}
                {isAdmin && <Row k={<T en="Own money" hi="अपना पैसा" />} v={inr((loan.disbursedAmountPaise ?? 0) - (loan.fromCollectionsPaise ?? 0))} />}
                {isAdmin && <Row k={<T en="From collections" hi="वसूली के पैसे से" />} v={inr(loan.fromCollectionsPaise ?? 0)} />}
              </dl>
            </Section>
          )}
          {isAdmin && loan.disbursedAt && (
            <Section en="Collector commission" hi="कलेक्टर का कमीशन"><CommissionForm loanId={loan.id} commissionPaise={loan.commissionPaise ?? 0} collectorName={loan.collector.name} /></Section>
          )}
        </div>
        <div>
          {canDecide && (
            <>
              <Section en="KYC documents" hi="KYC दस्तावेज़"><DocumentList docs={kycDocs} /></Section>
              <Section en="Approve or reject" hi="स्वीकृत या अस्वीकार">
                <DecisionForm loanId={loan.id} requestedPaise={loan.requestedAmountPaise} requestedInstalments={loan.requestedInstalments} requestedFrequency={loan.requestedFrequency} requestedTermDays={loan.requestedTermDays} requestedTotalPaise={loan.requestedTotalPaise} requestedProcessingFeePaise={loan.requestedProcessingFeePaise} requestedSkipSundays={loan.requestedSkipSundays} monthlyIncomePaise={loan.monthlyIncomePaise} availablePaise={availablePaise} />
              </Section>
            </>
          )}
          {isAdmin && loan.status === "APPROVED" && loan.terms && (
            <Section en="Record disbursement" hi="वितरण दर्ज करें">
              <DisburseForm loanId={loan.id} netPaise={loan.terms.principalPaise - loan.terms.processingFeePaise} accounts={accounts} frequency={loan.terms.frequency} termDays={loan.terms.termDays} availablePaise={availablePaise}
                initial={{ givenOn: loan.givenOn && istDateKey(loan.givenOn), firstDueDate: loan.firstDueDate && istDateKey(loan.firstDueDate), fromCollectionsPaise: loan.fromCollectionsPaise }} />
            </Section>
          )}
          {loan.ledger.rows.length > 0 && <Section en="Repayment schedule" hi="किस्त शेड्यूल"><ScheduleTable ledger={loan.ledger} /></Section>}
          <Section en="Proofs & documents" hi="प्रमाण और दस्तावेज़">
            <DocumentList docs={loanDocs} canDelete={isAdmin} />
            {isStaff && !["CLOSED", "WRITTEN_OFF", "REJECTED"].includes(loan.status) && <AddLoanAttachment loanId={loan.id} />}
          </Section>
        </div>
      </div>

      <Section en="Payment history" hi="भुगतान इतिहास">
        <PaymentsTable
          payments={loan.payments}
          receiptBase={receiptBase}
          actions={isStaff ? (p) => (p.status === "PENDING" ? <ReviewPaymentButtons paymentId={p.id} />
            : isAdmin && p.status === "CONFIRMED" && repayable ? <ChangePaymentDate paymentId={p.id} paidOn={p.paidOn} /> : null) : undefined}
        />
      </Section>

      {isAdmin && repayable && (
        <Section en="Write off" hi="बट्टे खाते"><WriteOffForm loanId={loan.id} /></Section>
      )}
    </>
  );
}
