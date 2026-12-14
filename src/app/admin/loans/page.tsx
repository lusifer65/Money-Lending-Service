import Link from "next/link";
import { requirePageActor } from "@/lib/auth";
import { LOAN_STATUSES, STATUS_LABELS, type LoanStatus } from "@/lib/constants";
import { fmtDate, inr } from "@/lib/money";
import { listLoans, syncVisibleLoans } from "@/lib/services/loans";
import { runningLoans } from "@/lib/services/collections";
import { Empty, PageTitle, StatusBadge, TableWrap, Tabs } from "@/components/ui";
import { RunningLoans } from "@/components/RunningLoans";
import { T } from "@/components/T";
import { Avatar, Icon } from "@/components/Icon";

const MAIN_FILTERS = [
  { s: "SUBMITTED", en: "To review", hi: "जांच बाकी" },
  { s: "APPROVED", en: "To disburse", hi: "वितरण बाकी" },
  { s: "ACTIVE", en: "Active", hi: "चालू" },
  { s: "OVERDUE", en: "Overdue", hi: "अतिदेय" },
  { s: "CLOSED", en: "Closed", hi: "बंद" },
] as const;
const OTHER_STATUSES: LoanStatus[] = ["DRAFT", "KYC_PENDING", "DISBURSED", "REJECTED", "WRITTEN_OFF"];

export default async function AdminLoans({ searchParams }: { searchParams: Promise<{ status?: string; today?: string; q?: string }> }) {
  const { user } = await requirePageActor(["ADMIN"]);
  const { status, today, q } = await searchParams;
  const valid = LOAN_STATUSES.includes(status as never) ? status : undefined;
  // Default view: running loans with today's collection. "All" and statuses are the full list.
  const running = !status || status === "RUNNING";
  await syncVisibleLoans(user);
  const otherActive = !!valid && OTHER_STATUSES.includes(valid as LoanStatus);
  const tabs = (
    <div className="mb-6 flex flex-wrap items-start gap-2">
      <div className="min-w-0 flex-1 [&>div]:!mb-0">
        <Tabs items={[
          { href: "/admin/loans", active: running, label: <T en="Running" hi="चालू लोन" /> },
          ...MAIN_FILTERS.map((f) => ({ href: `/admin/loans?status=${f.s}`, active: valid === f.s, label: <T en={f.en} hi={f.hi} /> })),
          { href: "/admin/loans?status=ALL", active: status === "ALL", label: <T en="All" hi="सभी" /> }]} />
      </div>
      <details className="relative">
        <summary className={`flex cursor-pointer list-none items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-inset [&::-webkit-details-marker]:hidden ${otherActive ? "bg-zinc-900 text-white ring-zinc-900" : "bg-white text-zinc-600 ring-zinc-200"}`}>
          {otherActive ? <T en={STATUS_LABELS[valid as LoanStatus].en} hi={STATUS_LABELS[valid as LoanStatus].hi} /> : <T en="Other" hi="अन्य" />}
          <Icon name="chevronDown" className="h-3.5 w-3.5" />
        </summary>
        <ul className="absolute right-0 z-20 mt-1.5 w-48 rounded-2xl bg-white p-1.5 shadow-pop ring-1 ring-zinc-900/[0.08]">
          {OTHER_STATUSES.map((st) => (
            <li key={st}><Link href={`/admin/loans?status=${st}`} className="block rounded-xl px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50"><T en={STATUS_LABELS[st].en} hi={STATUS_LABELS[st].hi} /></Link></li>
          ))}
        </ul>
      </details>
    </div>
  );
  if (running) {
    return (
      <>
        <PageTitle en="Loans" hi="लोन" />
        {tabs}
        <RunningLoans loans={await runningLoans(user)} filter={today} q={q} base="/admin" />
      </>
    );
  }
  const loans = await listLoans(user, valid);
  return (
    <>
      <PageTitle en="Loans" hi="लोन" />
      {tabs}
      <div className="card !px-4 !py-1 sm:!px-5">
        {loans.length === 0 ? <Empty icon="banknote" en="No loans" hi="कोई लोन नहीं" /> : (
          <>
            {/* Phones: tappable rows */}
            <ul className="divide-y divide-zinc-100 sm:hidden">
              {loans.map((l) => (
                <li key={l.id}>
                  <Link href={`/admin/loans/${l.id}`} className="flex items-center gap-3 py-3.5">
                    <Avatar name={l.customer.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold">{l.customer.name}</span>
                        <span className="font-bold tabular-nums">{inr(l.principalPaise ?? l.requestedAmountPaise)}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
                        <span className="truncate">{l.loanNo} · {l.collector.name}</span>
                        <StatusBadge status={l.status} />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden sm:block">
              <TableWrap>
                <thead><tr><th><T en="Loan" hi="लोन" /></th><th><T en="Customer" hi="ग्राहक" /></th><th><T en="Amount" hi="राशि" /></th><th><T en="Status" hi="स्थिति" /></th><th><T en="Collector" hi="कलेक्टर" /></th><th><T en="Updated" hi="अपडेट" /></th></tr></thead>
                <tbody>
                  {loans.map((l) => (
                    <tr key={l.id} className="hover:bg-zinc-50">
                      <td><Link className="link" href={`/admin/loans/${l.id}`}>{l.loanNo}</Link></td>
                      <td className="font-medium">{l.customer.name}<div className="text-xs font-normal text-zinc-500">{l.customer.customerNo}</div></td>
                      <td className="font-semibold">{inr(l.principalPaise ?? l.requestedAmountPaise)}</td>
                      <td><StatusBadge status={l.status} /></td>
                      <td>{l.collector.name}</td>
                      <td className="text-xs text-zinc-500">{fmtDate(l.submittedAt ?? l.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          </>
        )}
      </div>
    </>
  );
}
