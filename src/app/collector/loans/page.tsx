import Link from "next/link";
import { requirePageActor } from "@/lib/auth";
import { LOAN_STATUSES, STATUS_LABELS } from "@/lib/constants";
import { inr, fmtDate } from "@/lib/money";
import { listLoans } from "@/lib/services/loans";
import { Empty, PageTitle, StatusBadge, Tabs } from "@/components/ui";
import { Avatar, Icon } from "@/components/Icon";
import { T } from "@/components/T";

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { user } = await requirePageActor(["COLLECTOR"]);
  const { status } = await searchParams;
  const loans = await listLoans(user, LOAN_STATUSES.includes(status as never) ? status : undefined);
  return (
    <>
      <PageTitle en="Loans & applications" hi="लोन और आवेदन" />
      <Tabs items={[{ href: "/collector/loans", active: !status || !LOAN_STATUSES.includes(status as never), label: <T en="All" hi="सभी" /> },
        ...(["SUBMITTED", "KYC_PENDING", "DRAFT", "APPROVED", "ACTIVE", "OVERDUE", "REJECTED", "CLOSED"] as const).map((s) => ({ href: `/collector/loans?status=${s}`, active: status === s, label: <T en={STATUS_LABELS[s].en} hi={STATUS_LABELS[s].hi} /> }))]} />
      {loans.length === 0 ? <div className="card"><Empty icon="file" en="No loans here" hi="यहां कोई लोन नहीं" /></div> : (
        <ul className="divide-y divide-zinc-100 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-zinc-900/[0.06]">
          {loans.map((l) => (
            <li key={l.id}>
              <Link href={`/collector/loans/${l.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-zinc-50 sm:px-5">
                <Avatar name={l.customer.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{l.customer.name}</span>
                    <span className="font-bold tabular-nums">{inr(l.principalPaise ?? l.requestedAmountPaise)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
                    <span className="truncate">{l.loanNo} · {fmtDate(l.createdAt)}</span>
                    <StatusBadge status={l.status} />
                  </div>
                </div>
                <Icon name="chevronRight" className="h-4 w-4 text-zinc-300" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
