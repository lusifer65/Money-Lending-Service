import Link from "next/link";
import { fullAddress } from "@/lib/address";
import { requirePageActor } from "@/lib/auth";
import { inr } from "@/lib/money";
import { collectorDashboard } from "@/lib/services/reports";
import { myCash } from "@/lib/services/handovers";
import { Empty, Progress, Section, Stat, StatusBadge } from "@/components/ui";
import { Avatar, Icon } from "@/components/Icon";
import { T } from "@/components/T";

const today = (locale: string) =>
  new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

export default async function CollectorHome() {
  const { user } = await requirePageActor(["COLLECTOR"]);
  const [d, cash] = await Promise.all([collectorDashboard(user), myCash(user)]);
  const target = d.collectedTodayPaise + d.dueTodayPaise;
  return (
    <>
      <div className="mb-5">
        <p className="text-sm text-zinc-500"><T en={today("en-IN")} hi={today("hi-IN")} /></p>
        <h1 className="text-2xl font-bold tracking-tight"><T en={`Namaste, ${user.name}`} hi={`नमस्ते, ${user.name}`} /></h1>
      </div>

      {/* Today at a glance */}
      <div className="relative mb-4 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 to-brand-900 p-5 text-white shadow-lg shadow-brand-900/20 sm:p-6">
        <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-brand-100"><T en="Collected today" hi="आज वसूला" /></div>
            <div className="mt-1 text-3xl font-bold tabular-nums tracking-tight sm:text-4xl">{inr(d.collectedTodayPaise)}</div>
            <div className="mt-1 text-sm text-brand-100/90">{d.collectedTodayCount} {d.collectedTodayCount === 1 ? <T en="payment" hi="भुगतान" /> : <T en="payments" hi="भुगतान" />}</div>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20"><Icon name="wallet" className="h-6 w-6" /></span>
        </div>
        <div className="relative mt-5">
          <Progress value={d.collectedTodayPaise} max={target} tone="white" />
          <div className="mt-2 flex justify-between text-xs text-brand-100/90">
            <span><T en="Still due" hi="अभी बाकी" />: <b className="text-white">{inr(d.dueTodayPaise)}</b></span>
            <span>{d.dueList.length} <T en="visits left" hi="विज़िट बाकी" /></span>
          </div>
        </div>
      </div>

      {/* Cash collected from customers that still has to be given to the office */}
      <div className="card mb-4 flex items-center gap-3 !p-4">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${cash.inHandPaise > 0 ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-700"}`}><Icon name="wallet" className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-zinc-500"><T en="Cash to hand over to office" hi="ऑफिस में जमा करना है (नकद)" /></div>
          <div className={`text-xl font-bold tabular-nums ${cash.inHandPaise > 0 ? "text-amber-700" : "text-zinc-900"}`}>{inr(cash.inHandPaise)}</div>
        </div>
        <div className="text-right text-[11px] text-zinc-500">
          <T en="Handed over" hi="जमा किया" /><div className="font-semibold text-zinc-700 tabular-nums">{inr(cash.handedOverPaise)}</div>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3">
        <Stat en="Active loans" hi="चालू लोन" value={d.activeLoans} icon="banknote" href="/collector/loans" />
        <Stat en="Overdue loans" hi="अतिदेय लोन" value={d.overdueLoans} icon="alert" tone={d.overdueLoans ? "bad" : "default"} />
      </div>

      <Section en="Visit list — due now" hi="आज की सूची" flush action={d.dueList.length > 0 && <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600">{d.dueList.length}</span>}>
        {d.dueList.length === 0 ? <Empty icon="checkCircle" en="All collections done for now. Great work!" hi="अभी की सभी वसूली पूरी। बढ़िया!" /> : (
          <ul className="divide-y divide-zinc-100">
            {d.dueList.map((x) => (
              <li key={x.loanId} className="px-4 py-4 sm:px-5">
                <div className="flex items-start gap-3">
                  <Avatar name={x.customer.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{x.customer.name}</div>
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-zinc-500"><Icon name="mapPin" className="h-3.5 w-3.5" /><span className="truncate">{fullAddress(x.customer)}</span></div>
                      </div>
                      <div className="text-right">
                        <div className="text-base font-bold tabular-nums">{inr(x.dueNowPaise)}</div>
                        {x.daysOverdue > 0
                          ? <div className="text-xs font-medium text-red-600">{x.daysOverdue} <T en="days late" hi="दिन देरी" /></div>
                          : <StatusBadge status={x.status} />}
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Link href={`/collector/collect/${x.loanId}`} className="btn-primary min-h-10 flex-1"><Icon name="rupee" className="h-4 w-4" /><T en="Collect" hi="वसूलें" /></Link>
                      {x.customer.mobile && <a href={`tel:${x.customer.mobile}`} className="btn-secondary min-h-10 px-3.5" aria-label={`Call ${x.customer.name}`}><Icon name="phone" className="h-4 w-4" /><span className="hidden sm:inline"><T en="Call" hi="कॉल" /></span></a>}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section en="My applications" hi="मेरे आवेदन" action={<Link className="link text-sm" href="/collector/loans"><T en="View all" hi="सभी देखें" /></Link>}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {(["DRAFT", "KYC_PENDING", "SUBMITTED", "APPROVED", "REJECTED"] as const).map((s) => (
            <Link key={s} href={`/collector/loans?status=${s}`} className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2.5 ring-1 ring-zinc-900/5 transition-colors hover:bg-zinc-100">
              <StatusBadge status={s} />
              <b className="tabular-nums">{d.apps[s] ?? 0}</b>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}
