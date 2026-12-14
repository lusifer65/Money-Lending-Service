import Link from "next/link";
import { requirePageActor } from "@/lib/auth";
import { inr, istDateKey } from "@/lib/money";
import { dailyCollection, overdueReport } from "@/lib/services/reports";
import { Empty, PageTitle, Section, Stat, TableWrap } from "@/components/ui";
import { T } from "@/components/T";

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { user } = await requirePageActor(["COLLECTOR"]);
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : istDateKey();
  const [r, overdue] = await Promise.all([dailyCollection(user, date, user.id), overdueReport(user)]);
  return (
    <>
      <PageTitle en="My collection" hi="मेरी वसूली" />
      <form className="mb-4 flex items-end gap-2" method="get">
        <label><span className="label"><T en="Date" hi="तिथि" /></span><input type="date" name="date" defaultValue={date} className="input" /></label>
        <button className="btn-secondary"><T en="Show" hi="दिखाएं" /></button>
      </form>
      <div className="mb-4 grid grid-cols-2 gap-3"><Stat en="Collected" hi="वसूला" value={inr(r.totalPaise)} tone="good" /><Stat en="Payments" hi="भुगतान" value={r.rows.length} /></div>
      <Section en="Payments" hi="भुगतान">
        {r.rows.length === 0 ? <Empty en="No payments" hi="कोई भुगतान नहीं" /> : (
          <TableWrap><thead><tr><th><T en="Receipt" hi="रसीद" /></th><th><T en="Customer" hi="ग्राहक" /></th><th><T en="Amount" hi="राशि" /></th><th><T en="Mode" hi="माध्यम" /></th></tr></thead>
            <tbody>{r.rows.map((p) => <tr key={p.id}><td><Link className="link" href={`/collector/receipts/${p.id}`}>{p.receiptNo}</Link></td><td>{p.loan.customer.name}</td><td>{inr(p.amountPaise)}</td><td>{p.method}</td></tr>)}</tbody>
          </TableWrap>
        )}
      </Section>
      <Section en="My overdue customers" hi="मेरे अतिदेय ग्राहक">
        {overdue.length === 0 ? <Empty en="None" hi="कोई नहीं" /> : (
          <TableWrap><thead><tr><th><T en="Customer" hi="ग्राहक" /></th><th><T en="Overdue" hi="अतिदेय" /></th><th><T en="Days" hi="दिन" /></th></tr></thead>
            <tbody>{overdue.map((o) => <tr key={o.loanId}><td><Link className="link" href={`/collector/loans/${o.loanId}`}>{o.customer.name}</Link></td><td className="text-red-700">{inr(o.overduePaise)}</td><td>{o.daysOverdue}</td></tr>)}</tbody>
          </TableWrap>
        )}
      </Section>
    </>
  );
}
