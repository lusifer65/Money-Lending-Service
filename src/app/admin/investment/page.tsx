import Link from "next/link";
import { requirePageActor } from "@/lib/auth";
import { fmtDate, inr } from "@/lib/money";
import { investmentSummary } from "@/lib/services/investment";
import { Empty, PageTitle, Row, Section, StatusBadge, TableWrap } from "@/components/ui";
import { T } from "@/components/T";

/** How much of the owner's own money is in loans, how much was re-lent, and what has been earned. */
export default async function Investment() {
  const { user } = await requirePageActor(["ADMIN"]);
  const s = await investmentSummary(user);
  return (
    <>
      <PageTitle en="Investment & earnings" hi="निवेश और कमाई" sub={<T en="Your own money given as loans, and what it has earned." hi="लोन में लगाया आपका अपना पैसा और उससे हुई कमाई।" />} />

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <div className="card">
          <div className="text-xs font-medium text-zinc-500"><T en="Total invested (own money)" hi="कुल निवेश (अपना पैसा)" /></div>
          <div className="mt-1 text-3xl font-bold tabular-nums">{inr(s.ownPaise)}</div>
        </div>
        <div className="card">
          <div className="text-xs font-medium text-zinc-500"><T en="Total earned so far" hi="अब तक कुल कमाई" /></div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-brand-700">{inr(s.earnedPaise)}</div>
          <div className="mt-1 text-xs text-zinc-500"><T en="Interest received" hi="मिला ब्याज" /> {inr(s.interestPaise)} + <T en="processing fee" hi="प्रोसेसिंग फीस" /> {inr(s.feePaise)}{s.commissionPaise > 0 && <> − <T en="commission" hi="कमीशन" /> {inr(s.commissionPaise)}</>}</div>
        </div>
      </div>

      <Section en="Details" hi="पूरा हिसाब">
        <dl>
          <Row k={<T en="Total given to customers" hi="ग्राहकों को कुल दिया" />} v={<b>{inr(s.givenPaise)}</b>} />
          <Row k={<T en="From own money" hi="अपने पैसे से" />} v={inr(s.ownPaise)} />
          <Row k={<T en="From collections (re-lent)" hi="वसूली के पैसे से (दोबारा दिया)" />} v={inr(s.reusedPaise)} />
          <Row k={<T en="Total collected from customers" hi="ग्राहकों से कुल वसूली" />} v={<b>{inr(s.collectedPaise)}</b>} />
          <Row k={<T en="Collected, not yet re-lent" hi="वसूली में से अभी बचा" />} v={inr(s.availablePaise)} />
          <Row k={<T en="Interest still to come" hi="आने वाला ब्याज" />} v={inr(s.interestToComePaise)} />
          <Row k={<T en="Commission paid to collectors" hi="कलेक्टरों को दिया कमीशन" />} v={inr(s.commissionPaise)} />
          {s.lossPaise > 0 && <Row k={<T en="Loss on written-off loans" hi="बट्टे खाते का नुकसान" />} v={<span className="text-red-700">− {inr(s.lossPaise)}</span>} />}
        </dl>
        <p className="mt-3 text-xs text-zinc-500"><T en="Each payment is counted part principal, part interest. Only the interest part and the fee are earnings, minus commission paid." hi="हर भुगतान में कुछ मूलधन और कुछ ब्याज होता है। कमाई में केवल ब्याज और फीस गिनी जाती है, उसमें से दिया कमीशन घटता है।" /></p>
      </Section>

      <Section en="Loan by loan" hi="हर लोन का हिसाब">
        {s.rows.length === 0 ? <Empty icon="banknote" en="No money given yet" hi="अभी कोई पैसा नहीं दिया" /> : (
          <TableWrap>
            <thead><tr>
              <th><T en="Customer" hi="ग्राहक" /></th><th><T en="Given on" hi="कब दिया" /></th><th><T en="Given" hi="दिया" /></th><th><T en="Own money" hi="अपना पैसा" /></th>
              <th><T en="From collections" hi="वसूली से" /></th><th><T en="Collected" hi="वसूला" /></th><th><T en="Commission" hi="कमीशन" /></th><th><T en="Earned" hi="कमाई" /></th>
            </tr></thead>
            <tbody>
              {s.rows.map((r) => (
                <tr key={r.id}>
                  <td><Link className="link" href={`/admin/loans/${r.id}`}>{r.customerName}</Link> <StatusBadge status={r.status} /></td>
                  <td className="whitespace-nowrap">{fmtDate(r.givenOn)}</td>
                  <td className="font-semibold tabular-nums">{inr(r.givenPaise)}</td>
                  <td className="tabular-nums">{inr(r.ownPaise)}</td>
                  <td className="tabular-nums">{inr(r.reusedPaise)}</td>
                  <td className="tabular-nums">{inr(r.collectedPaise)}</td>
                  <td className="tabular-nums">{inr(r.commissionPaise)}</td>
                  <td className="tabular-nums text-brand-700">{inr(r.earnedPaise)}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Section>
    </>
  );
}
