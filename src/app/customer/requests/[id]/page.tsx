import { pageData, requirePageActor } from "@/lib/auth";
import { inr } from "@/lib/money";
import { getLoanDetail } from "@/lib/services/loans";
import { getOpenRequestForCustomer } from "@/lib/services/upload-requests";
import { requestLabel } from "@/lib/upload-request-label";
import { CustomerProofForm } from "@/components/forms/PaymentForms";
import { RequestDocumentForm } from "@/components/forms/UploadRequestForms";
import { Notice, PageTitle, Section } from "@/components/ui";
import { T } from "@/components/T";

/** Customer uploads what staff asked for (a document or a payment proof). */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requirePageActor(["CUSTOMER"]);
  const r = await pageData(getOpenRequestForCustomer(user, (await params).id));
  const label = requestLabel(r);
  const loan = r.kind === "PAYMENT_PROOF" && r.loanId ? await pageData(getLoanDetail(user, r.loanId)) : null;
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle en={`Upload: ${label.en}`} hi={`अपलोड करें: ${label.hi}`}
        sub={loan ? <span><T en="Loan" hi="लोन" /> {loan.loanNo} · <T en="Outstanding" hi="बकाया" /> {inr(loan.ledger.outstandingPaise)}</span> : undefined} />
      {r.message && <Notice tone="info"><b><T en="Message from staff" hi="स्टाफ का संदेश" />:</b> {r.message}</Notice>}
      {loan ? (
        <>
          <Notice tone="info"><T en="Pay only to the official company account shown on your agreement — never to a person's personal account." hi="केवल कंपनी के आधिकारिक खाते में भुगतान करें।" /></Notice>
          <Section en="Payment details" hi="भुगतान विवरण">
            <CustomerProofForm loanId={loan.id} requestId={r.id} suggestedPaise={loan.ledger.arrearsPaise || loan.instalmentPaise || 0} doneHref="/customer?sent=1" />
          </Section>
        </>
      ) : (
        <Section en="Choose file" hi="फ़ाइल चुनें">
          <RequestDocumentForm requestId={r.id} docType={r.docType ?? ""} doneHref="/customer?sent=1" />
          <p className="mt-3 text-xs text-zinc-500"><T en="Saved privately and encrypted. Only staff can see it." hi="निजी और एन्क्रिप्टेड रूप से सेव होता है। केवल स्टाफ देख सकता है।" /></p>
        </Section>
      )}
    </div>
  );
}
