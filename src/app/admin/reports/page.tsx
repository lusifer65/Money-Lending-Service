import Link from "next/link";
import { requirePageActor } from "@/lib/auth";
import { fmtDate, inr, istDateKey } from "@/lib/money";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/constants";
import { collectorPerformance, dailyCollection, overdueReport } from "@/lib/services/reports";
import { Empty, PageTitle, Section, Stat, TableWrap, Tabs } from "@/components/ui";
import { T } from "@/components/T";
import { splitBi } from "@/lib/i18n";

const D = /^\d{4}-\d{2}-\d{2}$/;
const TABS = [
  { k: "daily", en: "Daily collection", hi: "दैनिक वसूली" },
  { k: "overdue", en: "Overdue", hi: "अतिदेय" },
  { k: "collectors", en: "Collector-wise", hi: "कलेक्टर अनुसार" },
];

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; date?: string; from?: string; to?: string }> }) {
  const { user } = await requirePageActor(["ADMIN"]);
  const sp = await searchParams;
  const tab = TABS.some((t) => t.k === sp.tab) ? sp.tab! : "daily";
  const today = istDateKey();
  const date = sp.date && D.test(sp.date) ? sp.date : today;
  const from = sp.from && D.test(sp.from) ? sp.from : istDateKey(new Date(Date.now() - 6 * 86_400_000));
  const to = sp.to && D.test(sp.to) ? sp.to : today;

  return (
    <>
      <PageTitle en="Reports" hi="रिपोर्ट" />
      <Tabs items={TABS.map((t) => ({ href: `/admin/reports?tab=${t.k}`, active: tab === t.k, label: <T en={t.en} hi={t.hi} /> }))} />
      {tab === "daily" && <Daily date={date} user={user} />}
      {tab === "overdue" && <Overdue user={user} />}
      {tab === "collectors" && <Collectors from={from} to={to} />}
    </>
  );
}

async function Daily({ date, user }: { date: string; user: Awaited<ReturnType<typeof requirePageActor>>["user"] }) {
  const r = await dailyCollection(user, date);
  return (
    <>
      <form className="mb-4 flex flex-wrap items-end gap-2" method="get">
        <input type="hidden" name="tab" value="daily" />
        <label><span className="label"><T en="Date" hi="तिथि" /></span><input type="date" name="date" defaultValue={date} className="input" /></label>
        <button className="btn-secondary"><T en="Show" hi="दिखाएं" /></button>
        <a className="btn-secondary" href={`/api/reports/daily?format=csv&date=${date}`}><T en="Export CSV" hi="CSV डाउनलोड" /></a>
      </form>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat en="Total" hi="कुल" value={inr(r.totalPaise)} tone="good" />
        {Object.entries(r.byMethod).map(([m, v]) => <Stat key={m} en={splitBi(PAYMENT_METHOD_LABELS[m as PaymentMethod] ?? m)?.en ?? m} hi={splitBi(PAYMENT_METHOD_LABELS[m as PaymentMethod] ?? m)?.hi ?? m} value={inr(v)} />)}
      </div>
      <Section en="By collector" hi="कलेक्टर अनुसार">
        {Object.keys(r.byCollector).length === 0 ? <Empty en="No collections" hi="कोई वसूली नहीं" /> : (
          <TableWrap><thead><tr><th><T en="Collector" hi="कलेक्टर" /></th><th><T en="Payments" hi="भुगतान" /></th><th><T en="Amount" hi="राशि" /></th></tr></thead>
            <tbody>{Object.entries(r.byCollector).map(([k, c]) => <tr key={k}><td>{c.name}</td><td>{c.count}</td><td className="font-medium">{inr(c.amountPaise)}</td></tr>)}</tbody>
          </TableWrap>
        )}
      </Section>
      <Section en="All payments" hi="सभी भुगतान">
        {r.rows.length === 0 ? <Empty en="No payments" hi="कोई भुगतान नहीं" /> : (
          <TableWrap><thead><tr><th><T en="Receipt" hi="रसीद" /></th><th><T en="Loan" hi="लोन" /></th><th><T en="Customer" hi="ग्राहक" /></th><th><T en="Amount" hi="राशि" /></th><th><T en="Mode" hi="माध्यम" /></th><th><T en="By" hi="द्वारा" /></th></tr></thead>
            <tbody>{r.rows.map((p) => <tr key={p.id}><td><Link className="link" href={`/admin/receipts/${p.id}`}>{p.receiptNo}</Link></td><td>{p.loan.loanNo}</td><td>{p.loan.customer.name}</td><td>{inr(p.amountPaise)}</td><td>{p.method}</td><td>{p.collectedBy?.name}</td></tr>)}</tbody>
          </TableWrap>
        )}
      </Section>
    </>
  );
}

async function Overdue({ user }: { user: Awaited<ReturnType<typeof requirePageActor>>["user"] }) {
  const rows = await overdueReport(user);
  return (
    <Section en="Overdue loans" hi="अतिदेय लोन" action={<a className="btn-secondary min-h-9 text-xs" href="/api/reports/overdue?format=csv"><T en="Export CSV" hi="CSV डाउनलोड" /></a>}>
      {rows.length === 0 ? <Empty en="No overdue loans" hi="कोई अतिदेय लोन नहीं" /> : (
        <TableWrap><thead><tr><th><T en="Loan" hi="लोन" /></th><th><T en="Customer" hi="ग्राहक" /></th><th><T en="Collector" hi="कलेक्टर" /></th><th><T en="Overdue" hi="अतिदेय" /></th><th><T en="Days" hi="दिन" /></th><th><T en="Outstanding" hi="बकाया" /></th><th><T en="Last paid" hi="अंतिम भुगतान" /></th></tr></thead>
          <tbody>{rows.map((o) => <tr key={o.loanId}><td><Link className="link" href={`/admin/loans/${o.loanId}`}>{o.loanNo}</Link></td><td>{o.customer.name}</td><td>{o.collector.name}</td><td className="font-medium text-red-700">{inr(o.overduePaise)}</td><td>{o.daysOverdue}</td><td>{inr(o.outstandingPaise)}</td><td>{fmtDate(o.lastPaidOn)}</td></tr>)}</tbody>
        </TableWrap>
      )}
    </Section>
  );
}

async function Collectors({ from, to }: { from: string; to: string }) {
  const rows = await collectorPerformance(from, to);
  return (
    <>
      <form className="mb-4 flex flex-wrap items-end gap-2" method="get">
        <input type="hidden" name="tab" value="collectors" />
        <label><span className="label"><T en="From" hi="से" /></span><input type="date" name="from" defaultValue={from} className="input" /></label>
        <label><span className="label"><T en="To" hi="तक" /></span><input type="date" name="to" defaultValue={to} className="input" /></label>
        <button className="btn-secondary"><T en="Show" hi="दिखाएं" /></button>
        <a className="btn-secondary" href={`/api/reports/collectors?format=csv&from=${from}&to=${to}`}><T en="Export CSV" hi="CSV डाउनलोड" /></a>
      </form>
      <Section en="Collector performance" hi="कलेक्टर प्रदर्शन">
        {rows.length === 0 ? <Empty en="No collectors" hi="कोई कलेक्टर नहीं" /> : (
          <TableWrap><thead><tr><th><T en="Collector" hi="कलेक्टर" /></th><th><T en="Customers" hi="ग्राहक" /></th><th><T en="Active loans" hi="चालू लोन" /></th><th><T en="Due" hi="देय" /></th><th><T en="Collected" hi="वसूला" /></th><th><T en="Efficiency" hi="दक्षता" /></th><th><T en="Overdue" hi="अतिदेय" /></th></tr></thead>
            <tbody>{rows.map((c) => <tr key={c.id}><td>{c.name}{c.status !== "ACTIVE" && <> (<T en="blocked" hi="ब्लॉक" />)</>}</td><td>{c.customers}</td><td>{c.activeLoans}</td><td>{inr(c.duePaise)}</td><td className="font-medium">{inr(c.collectedPaise)}</td><td>{c.efficiencyPct == null ? "—" : `${c.efficiencyPct}%`}</td><td>{c.overdueLoans} · {inr(c.overduePaise)}</td></tr>)}</tbody>
          </TableWrap>
        )}
      </Section>
    </>
  );
}
