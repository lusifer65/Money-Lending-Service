import Link from "next/link";
import { requirePageActor } from "@/lib/auth";
import { inr } from "@/lib/money";
import { adminDashboard } from "@/lib/services/reports";
import { runningLoans } from "@/lib/services/collections";
import { collectorCashSummary } from "@/lib/services/handovers";
import { TodayActions } from "@/components/forms/TodayActions";
import { HandoverButton } from "@/components/forms/HandoverForm";
import { PageTitle } from "@/components/ui";
import { Avatar, Icon, type IconName } from "@/components/Icon";
import { T } from "@/components/T";

const todayLabel = (locale: string) =>
  new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

export default async function AdminDashboard() {
  const { user } = await requirePageActor(["ADMIN"]);
  const [d, cash] = await Promise.all([adminDashboard(user), collectorCashSummary()]);
  const t = d.today;
  // Customers with an instalment today (or already updated today), unpaid first.
  const dueToday = (await runningLoans(user))
    .filter((l) => l.today.expectedPaise > 0 || l.today.receivedPaise > 0 || l.today.state === "NOT_RECEIVED")
    .sort((a, b) => Number(a.today.receivedPaise > 0) - Number(b.today.receivedPaise > 0));
  // Only collectors still holding cash, most first.
  const holding = cash.rows.filter((r) => r.inHandPaise > 0).sort((a, b) => b.inHandPaise - a.inHandPaise);
  const paidToday = dueToday.filter((l) => l.today.receivedPaise > 0).length;

  // Work queues: these need someone to act.
  const queues: { href: string; icon: IconName; count: number; en: string; hi: string; urgent?: boolean }[] = [
    { href: "/admin/loans?status=SUBMITTED", icon: "checkCircle", count: d.pendingApps, en: "Applications to review", hi: "जांच हेतु आवेदन" },
    { href: "/admin/loans?status=APPROVED", icon: "banknote", count: d.awaitingDisbursal, en: "Approved, waiting for disbursement", hi: "स्वीकृत, वितरण बाकी" },
    { href: "/admin/payments", icon: "inbox", count: d.pendingVerify, en: "Payment proofs to verify", hi: "भुगतान प्रमाण जांचें" },
    { href: "/admin/grievances", icon: "message", count: d.openGrievances, en: "Open grievances", hi: "खुली शिकायतें", urgent: true },
  ];
  const pending = queues.reduce((s, q) => s + q.count, 0);

  // Key numbers at a glance (today's collection first).
  const kpis: { en: string; hi: string; value: string; sub?: React.ReactNode; tone?: string; href?: string }[] = [
    { en: "To collect today", hi: "आज कुल वसूली", value: inr(t.expectedPaise), tone: "text-brand-700", href: "/admin/loans",
      sub: <><T en="Today's instalments" hi="आज की किस्तें" /> {inr(t.scheduledPaise)}{t.carriedPaise > 0 && <> + <T en="earlier pending" hi="पिछला बकाया" /> {inr(t.carriedPaise)}</>}</> },
    { en: "Total disbursed", hi: "कुल वितरित", value: inr(d.totalDisbursedPaise) },
    { en: "Total collected", hi: "कुल वसूली", value: inr(d.totalCollectedPaise), tone: "text-brand-700" },
    { en: "Pending balance", hi: "बकाया राशि", value: inr(d.outstandingPaise) },
    { en: "Overdue", hi: "अतिदेय", value: inr(d.overduePaise), tone: d.overdueLoans ? "text-red-600" : undefined,
      sub: <>{d.overdueLoans} <T en={d.overdueLoans === 1 ? "loan" : "loans"} hi="लोन" /></>, href: "/admin/loans?status=OVERDUE" },
    { en: "Active loans", hi: "चालू लोन", value: String(d.activeLoans), sub: <>{d.activeCustomers} <T en="customers" hi="ग्राहक" /></>, href: "/admin/loans" },
  ];

  return (
    <>
      <PageTitle en="Dashboard" hi="डैशबोर्ड" sub={<T en={todayLabel("en-IN")} hi={todayLabel("hi-IN")} />} />

      {/* Cash collectors are holding: mark it received when they hand it over. */}
      <details open className="group card mb-6 !p-0">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="flex-1 font-semibold"><T en="Cash from collectors" hi="कलेक्टरों से नकद" /></span>
          <span className={`text-sm font-bold tabular-nums ${cash.totalInHandPaise > 0 ? "text-amber-700" : "text-zinc-500"}`}>{inr(cash.totalInHandPaise)}</span>
          <Icon name="chevronDown" className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-180" />
        </summary>
        {holding.length === 0 ? (
          <div className="border-t border-zinc-100 px-4 py-4 text-sm text-zinc-500 sm:px-5"><T en="All cash received. No collector is holding cash." hi="सारा नकद मिल गया। किसी कलेक्टर के पास नकद नहीं।" /></div>
        ) : (
          <ul className="divide-y divide-zinc-100 border-t border-zinc-100">
            {holding.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                <Avatar name={c.name} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{c.name}</div>
                  <div className="text-xs text-zinc-500">
                    <T en="Today" hi="आज" /> {inr(c.cashTodayPaise)} · <T en="handed over" hi="जमा किया" /> {inr(c.handedOverPaise)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-zinc-500"><T en="With collector" hi="कलेक्टर के पास" /></div>
                  <div className="font-bold tabular-nums text-amber-700">{inr(c.inHandPaise)}</div>
                </div>
                <HandoverButton collectorId={c.id} collectorName={c.name} inHandPaise={c.inHandPaise} />
              </li>
            ))}
          </ul>
        )}
        <Link href="/admin/cash" className="block border-t border-zinc-100 px-4 py-3 text-center text-xs font-semibold text-brand-700 hover:bg-zinc-50 sm:px-5">
          <T en="See all handovers" hi="सभी जमा देखें" />
        </Link>
      </details>

      {/* KPI cards */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {kpis.map((k) => {
          const body = (
            <>
              <div className="text-xs font-medium text-zinc-500"><T en={k.en} hi={k.hi} /></div>
              <div className={`mt-1 text-xl font-bold tabular-nums ${k.tone ?? "text-zinc-900"}`}>{k.value}</div>
              {k.sub && <div className="mt-0.5 text-xs text-zinc-500">{k.sub}</div>}
            </>
          );
          const cls = "card block !p-4";
          return k.href
            ? <Link key={k.en} href={k.href} className={`${cls} transition-shadow hover:shadow-pop`}>{body}</Link>
            : <div key={k.en} className={cls}>{body}</div>;
        })}
      </div>

      {/* Today's instalments by customer: who pays today, with Received / Not received. */}
      <details open className="group card mb-6 !p-0">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="flex-1 font-semibold"><T en="Today's instalments" hi="आज की किस्तें" /></span>
          <span className="text-xs font-semibold text-zinc-500 tabular-nums">
            {paidToday}/{dueToday.length} <T en="paid" hi="जमा" />
          </span>
          <Icon name="chevronDown" className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-180" />
        </summary>
        {dueToday.length === 0 ? (
          <div className="border-t border-zinc-100 px-4 py-4 text-sm text-zinc-500 sm:px-5"><T en="No instalments due today." hi="आज कोई किस्त नहीं।" /></div>
        ) : (
          <ul className="divide-y divide-zinc-100 border-t border-zinc-100">
            {dueToday.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                <Link href={`/admin/loans/${l.id}`} className="flex min-w-0 flex-1 basis-48 items-center gap-3">
                  <Avatar name={l.customer.name} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{l.customer.name}</div>
                    <div className="text-xs text-zinc-500"><T en="Due" hi="देय" /> <b className="text-zinc-800 tabular-nums">{inr(l.today.expectedPaise)}</b> · {l.collector.name}</div>
                  </div>
                </Link>
                <TodayActions loanId={l.id} loanLabel={l.customer.name} state={l.today.state} expectedPaise={l.today.expectedPaise}
                  receivedPaise={l.today.receivedPaise} outstandingPaise={l.outstandingPaise} instalmentPaise={l.instalmentPaise}
                  collectHref={`/admin/collect/${l.id}`} />
              </li>
            ))}
          </ul>
        )}
      </details>

      {/* Needs attention: folded; a red dot on the right shows something is waiting. */}
      <details className="group card mb-6 !p-0">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="flex-1 font-semibold"><T en="Needs attention" hi="ध्यान दें" /></span>
          {pending > 0 ? (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-red-600">
              {pending}
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
              </span>
            </span>
          ) : (
            <span className="text-xs font-medium text-zinc-400"><T en="All clear" hi="सब ठीक" /></span>
          )}
          <Icon name="chevronDown" className="h-4 w-4 text-zinc-400 transition-transform group-open:rotate-180" />
        </summary>
        <ul className="divide-y divide-zinc-100 border-t border-zinc-100">
          {queues.map((q) => {
            const hot = q.count > 0;
            return (
              <li key={q.href}>
                <Link href={q.href} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-zinc-50 sm:px-5">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${hot ? (q.urgent ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700") : "bg-zinc-100 text-zinc-400"}`}><Icon name={q.icon} className="h-[18px] w-[18px]" /></span>
                  <span className="min-w-0 flex-1 text-sm font-medium text-zinc-700"><T en={q.en} hi={q.hi} /></span>
                  <span className={`min-w-8 rounded-full px-2 py-0.5 text-center text-sm font-bold tabular-nums ${hot ? "bg-zinc-900 text-white" : "bg-zinc-100 text-zinc-500"}`}>{q.count}</span>
                  <Icon name="chevronRight" className="h-4 w-4 text-zinc-300" />
                </Link>
              </li>
            );
          })}
        </ul>
      </details>

    </>
  );
}
