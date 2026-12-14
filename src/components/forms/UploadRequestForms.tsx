"use client";
import { useRef, useState } from "react";
import { api, useAction } from "@/lib/client";
import { tr } from "@/lib/lang-client";
import type { DocType } from "@/lib/constants";
import { requestLabel } from "@/lib/upload-request-label";
import { FormError } from "../FormBits";
import { Opt } from "../Opt";
import { T } from "../T";
import { shrinkImage } from "./CustomerFields";

const ASKABLE: DocType[] = ["PHOTO", "AADHAAR", "AADHAAR_BACK", "PAN", "CANCELLED_CHEQUE", "OTHER_KYC"];

/** Staff: ask the customer to upload a document or a payment proof. */
export function AskUploadForm({ customerId, loans }: { customerId: string; loans: { id: string; loanNo: string }[] }) {
  const { busy, error, success, run } = useAction();
  const [what, setWhat] = useState<string>(ASKABLE[0]);
  const [message, setMessage] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const proofLoan = what.startsWith("PROOF:") ? what.slice(6) : null;
        const json = proofLoan
          ? { customerId, kind: "PAYMENT_PROOF", loanId: proofLoan, message }
          : { customerId, kind: "DOCUMENT", docType: what, message };
        run(() => api("/api/upload-requests", { json }), { message: "Customer will see this when they log in / ग्राहक को लॉगिन पर दिखेगा" }).then((r) => { if (r) setMessage(""); });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label"><T en="What to upload" hi="क्या अपलोड करना है" /></span>
          <select value={what} onChange={(e) => setWhat(e.target.value)} className="input">
            {ASKABLE.map((t) => {
              const l = requestLabel({ kind: "DOCUMENT", docType: t });
              return <Opt key={t} value={t} en={l.en} hi={l.hi} />;
            })}
            {loans.map((l) => <Opt key={l.id} value={`PROOF:${l.id}`} en={`Payment proof (loan ${l.loanNo})`} hi={`भुगतान प्रमाण (लोन ${l.loanNo})`} />)}
          </select>
        </label>
        <label className="block">
          <span className="label"><T en="Message (optional)" hi="संदेश (वैकल्पिक)" /></span>
          <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} className="input" placeholder={tr("e.g. Photo is not clear", "जैसे: फोटो साफ़ नहीं है")} />
        </label>
      </div>
      <FormError error={error} success={success} />
      <button className="btn-primary" disabled={busy}><T en="Ask customer" hi="ग्राहक से मांगें" /></button>
    </form>
  );
}

/** Staff: withdraw an open request. */
export function CancelRequestButton({ id }: { id: string }) {
  const { busy, error, run } = useAction();
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" disabled={busy} onClick={() => { if (confirm(tr("Cancel this request?", "यह अनुरोध रद्द करें?"))) run(() => api(`/api/upload-requests/${id}`, { method: "DELETE" })); }}
        className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50">
        <T en="Cancel" hi="रद्द करें" />
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}

/** Customer: upload the document staff asked for. */
export function RequestDocumentForm({ requestId, docType, doneHref }: { requestId: string; docType: string; doneHref: string }) {
  const { busy, error, run } = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [bothSides, setBothSides] = useState(false);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const file = fileRef.current?.files?.[0];
        if (!file) return;
        run(async () => {
          const fd = new FormData();
          fd.set("file", await shrinkImage(file));
          if (docType === "AADHAAR") fd.set("bothSides", String(bothSides));
          return api(`/api/upload-requests/${requestId}/document`, { form: fd });
        }, { redirect: doneHref });
      }}
    >
      <label className="block">
        <span className="label"><T en="Photo or PDF (max 5 MB)" hi="फोटो या PDF (अधिकतम 5 MB)" /></span>
        <input ref={fileRef} type="file" accept={docType === "PHOTO" ? "image/*" : "image/*,application/pdf"} capture={docType === "PHOTO" ? "user" : undefined} className="input" required />
      </label>
      {docType === "AADHAAR" && (
        <label className="flex items-start gap-2 text-sm text-zinc-700">
          <input type="checkbox" checked={bothSides} onChange={(e) => setBothSides(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-700" />
          <T en="This file shows both sides of my Aadhaar" hi="इस फ़ाइल में आधार के दोनों तरफ़ हैं" />
        </label>
      )}
      <FormError error={error} />
      <button className="btn-primary w-full" disabled={busy}>{busy ? <T en="Uploading…" hi="अपलोड हो रहा है…" /> : <T en="Upload" hi="अपलोड करें" />}</button>
    </form>
  );
}
