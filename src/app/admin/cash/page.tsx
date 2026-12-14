import { requirePageActor } from "@/lib/auth";
import { fmtDate, inr } from "@/lib/money";
import { collectorCashSummary, listHandovers } from "@/lib/services/handovers";
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from "@/lib/constants";
import { HandoverButton } from "@/components/forms/HandoverForm";
import { Empty, PageTitle, Section, TableWrap } from "@/components/ui";
import { Avatar } from "@/components/Icon";
import { L, T } from "@/components/T";

/** Cash collectors are holding, and the handovers admin has received. */
export default async function CollectorCash() {
  const { user } = await requirePageActor(["ADMIN"]);
  const [{ rows, totalInHandPaise }, history] = await Promise.all([collectorCashSummary(), listHandovers(user)]);
  return (
    <>
      <PageTitle en="Collector cash" hi="कलेक्टर नकद" sub={<T en="Cash collected from customers that collectors still have to hand over." hi="ग्राहकों से वसूला नकद जो कलेक्टर को अभी जमा करना है।" />} />

      <div className="card mb-6">
        <div className="text-xs font-medium text-zinc-500"><T en="Cash with collectors" hi="कलेक्टरों के पास नकद" /></div>
        <div className={`mt-1 text-3xl font-bold tabular-nums ${totalInHandPaise > 0 ? "text-amber-700" : "text-zinc-900"}`}>{inr(totalInHandPaise)}</div>
      </div>

      <Section en="Collectors" hi="कलेक्टर" flush>
        {rows.length === 0 ? <div className="p-4"><Empty en="No collectors" hi="कोई कलेक्टर नहीं" /></div> : (
          <ul className="divide-y divide-zinc-100">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-5">
                <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                  <Avatar name={c.name} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{c.name}</div>
                    <div className="text-xs text-zinc-500">
                      <T en="Cash collected" hi="वसूला नकद" /> {inr(c.collectedPaise)} · <T en="handed over" hi="जमा किया" /> {inr(c.handedOverPaise)}
                    </div>
                    <div className="text-xs text-zinc-500">
                      <T en="Today" hi="आज" /> {inr(c.cashTodayPaise)}
                      {c.last && <> · <T en="last received" hi="पिछली बार" /> {inr(c.last.amountPaise)} ({fmtDate(c.last.receivedOn)})</>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[11px] text-zinc-500"><T en="With collector" hi="कलेक्टर के पास" /></div>
                    <div className={`font-bold tabular-nums ${c.inHandPaise > 0 ? "text-amber-700" : "text-zinc-400"}`}>{inr(c.inHandPaise)}</div>
                  </div>
                  <HandoverButton collectorId={c.id} collectorName={c.name} inHandPaise={c.inHandPaise} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section en="Received from collectors" hi="कलेक्टरों से प्राप्त">
        {history.length === 0 ? <Empty icon="wallet" en="Nothing received yet" hi="अभी कुछ प्राप्त नहीं" /> : (
          <TableWrap>
            <thead><tr><th><T en="Date" hi="तारीख" /></th><th><T en="Collector" hi="कलेक्टर" /></th><th><T en="Amount" hi="राशि" /></th><th><T en="Mode" hi="माध्यम" /></th><th><T en="Note" hi="नोट" /></th></tr></thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="whitespace-nowrap">{fmtDate(h.receivedOn)}</td>
                  <td>{h.collector.name}</td>
                  <td className="font-semibold tabular-nums">{inr(h.amountPaise)}</td>
                  <td><L text={PAYMENT_METHOD_LABELS[h.method as PaymentMethod] ?? h.method} />{h.referenceNo && <div className="text-xs text-zinc-500">{h.referenceNo}</div>}</td>
                  <td className="text-xs text-zinc-500">{h.note ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Section>
    </>
  );
}
