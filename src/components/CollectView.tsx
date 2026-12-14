import { notFound } from "next/navigation";
import type { SessionUser } from "@/lib/auth-types";
import { pageData } from "@/lib/auth";
import { REPAYABLE_STATUSES, type LoanStatus } from "@/lib/constants";
import { inr } from "@/lib/money";
import { getLoanDetail } from "@/lib/services/loans";
import { listCompanyAccounts } from "@/lib/services/admin";
import { CollectionForm } from "./forms/PaymentForms";
import { Notice, PageTitle, Section, StatusBadge } from "./ui";
import { Avatar } from "./Icon";
import { T } from "./T";

export async function CollectView({ user, loanId, base }: { user: SessionUser; loanId: string; base: "/admin" | "/collector" }) {
  const loan = await pageData(getLoanDetail(user, loanId));
  if (!REPAYABLE_STATUSES.includes(loan.status as LoanStatus)) notFound();
  const accounts = await listCompanyAccounts(true);
  const l = loan.ledger;
  const suggested = l.arrearsPaise > 0 ? l.arrearsPaise : loan.instalmentPaise ?? 0;
  const quick = [
    { en: "Instalment", hi: "किस्त", paise: loan.instalmentPaise ?? 0 },
    { en: "Due now", hi: "अभी देय", paise: l.arrearsPaise },
    { en: "Full balance", hi: "पूरा बकाया", paise: l.outstandingPaise },
  ].filter((q, i, all) => q.paise > 0 && q.paise <= l.outstandingPaise && all.findIndex((x) => x.paise === q.paise) === i);
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle en="Daily collection" hi="दैनिक वसूली" back={base} />
      <div className="card mb-4">
        <div className="flex items-center gap-3">
          <Avatar name={loan.customer.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-semibold">{loan.customer.name}</div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">{loan.loanNo} <StatusBadge status={loan.status} /></div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-zinc-50 px-2 py-3">
            <div className="text-[11px] font-medium text-zinc-500"><T en="Instalment" hi="किस्त" /></div>
            <div className="mt-0.5 font-bold tabular-nums">{inr(loan.instalmentPaise)}</div>
          </div>
          <div className={`rounded-xl px-2 py-3 ${l.overduePaise > 0 ? "bg-red-50" : "bg-amber-50"}`}>
            <div className="text-[11px] font-medium text-zinc-500"><T en="Due now" hi="अभी देय" /></div>
            <div className={`mt-0.5 font-bold tabular-nums ${l.overduePaise > 0 ? "text-red-700" : "text-amber-800"}`}>{inr(l.arrearsPaise)}</div>
            {l.overduePaise > 0 && <div className="text-[11px] text-red-600">{l.daysOverdue} <T en="days late" hi="दिन देरी" /></div>}
          </div>
          <div className="rounded-xl bg-zinc-50 px-2 py-3">
            <div className="text-[11px] font-medium text-zinc-500"><T en="Balance" hi="कुल बकाया" /></div>
            <div className="mt-0.5 font-bold tabular-nums">{inr(l.outstandingPaise)}</div>
          </div>
        </div>
      </div>
      <Notice tone="info"><T en="Be polite. Never threaten, shame or share customer details with others." hi="विनम्र रहें; धमकी या शर्मिंदा न करें।" /></Notice>
      <Section en="Record payment" hi="भुगतान दर्ज करें">
        <CollectionForm loanId={loan.id} suggestedPaise={suggested} outstandingPaise={l.outstandingPaise} quick={quick} accounts={accounts.map((a) => ({ id: a.id, label: a.label, accountMasked: a.accountMasked }))} receiptBase={`${base}/receipts`} />
      </Section>
    </div>
  );
}
