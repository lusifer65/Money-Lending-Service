import Link from "next/link";
import { requirePageActor } from "@/lib/auth";
import { fmtDate, inr } from "@/lib/money";
import { listPendingPayments } from "@/lib/services/payments";
import { listDocuments } from "@/lib/services/documents";
import { ReviewPaymentButtons } from "@/components/forms/PaymentForms";
import { Empty, PageTitle, Section } from "@/components/ui";
import { T } from "@/components/T";

export default async function Page() {
  const { user } = await requirePageActor(["ADMIN"]);
  const pending = await listPendingPayments(user);
  const docs = pending.length ? await listDocuments(user, { paymentIds: pending.map((p) => p.id) }) : [];
  return (
    <>
      <PageTitle en="Verify customer payments" hi="ग्राहक भुगतान सत्यापन" />
      <Section en="Pending proofs" hi="जांच बाकी">
        {pending.length === 0 ? <Empty en="Nothing to verify" hi="कुछ भी बाकी नहीं" /> : (
          <ul className="divide-y divide-zinc-100">
            {pending.map((p) => {
              const proof = docs.find((d) => d.paymentId === p.id);
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div>
                    <div className="font-medium">{inr(p.amountPaise)} · {p.method} · {p.referenceNo}</div>
                    <div className="text-zinc-500"><Link className="link" href={`/admin/loans/${p.loan.id}`}>{p.loan.loanNo}</Link> · {p.loan.customer.name} · <T en="paid" hi="भुगतान" /> {fmtDate(p.paidOn)}</div>
                    {proof?.url && <a className="link text-xs" href={proof.url} target="_blank" rel="noopener noreferrer"><T en="View screenshot" hi="स्क्रीनशॉट देखें" /></a>}
                  </div>
                  <ReviewPaymentButtons paymentId={p.id} />
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </>
  );
}
