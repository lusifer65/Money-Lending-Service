"use client";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import { inr, istDateKey } from "@/lib/money";
import { Field, FormError } from "../FormBits";
import { T } from "../T";
import { Opt } from "../Opt";
import { Icon } from "../Icon";
import { tr } from "@/lib/lang-client";

const newKey = () => crypto.randomUUID();

const METHODS = [
  { value: "CASH", en: "Cash", hi: "नकद", icon: "banknote" },
  { value: "UPI", en: "UPI", hi: "UPI", icon: "phone" },
  { value: "BANK_TRANSFER", en: "Bank", hi: "बैंक", icon: "building" },
] as const;

export function CollectionForm({ loanId, suggestedPaise, outstandingPaise, accounts, receiptBase, quick = [] }: {
  loanId: string; suggestedPaise: number; outstandingPaise: number; accounts: { id: string; label: string; accountMasked: string }[]; receiptBase: string;
  quick?: { en: string; hi: string; paise: number }[];
}) {
  const { busy, error, run } = useAction();
  const [method, setMethod] = useState("CASH");
  const [amount, setAmount] = useState((Math.min(suggestedPaise, outstandingPaise) / 100).toFixed(2));
  // One idempotency key per form instance: double taps / retries cannot create two entries.
  const [key, setKey] = useState(newKey);
  const today = istDateKey();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("loanId", loanId);
        fd.set("idempotencyKey", key);
        const amt = Number(fd.get("amount"));
        if (!confirm(tr(`Record ${inr(Math.round(amt * 100))} received? / ${inr(Math.round(amt * 100))} प्राप्त दर्ज करें?`))) return;
        run(() => api<{ id: string }>("/api/payments", { form: fd }), { redirect: (r) => `${receiptBase}/${r.id}` }).then((r) => { if (r) setKey(newKey()); });
      }}
    >
      <Field en="Amount received (₹)" hi="प्राप्त राशि" hint={`Outstanding: ${inr(outstandingPaise)} / बकाया: ${inr(outstandingPaise)}`}>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-xl font-semibold text-zinc-400">₹</span>
          <input name="amount" type="number" inputMode="decimal" step="0.01" min={1} max={outstandingPaise / 100} value={amount} onChange={(e) => setAmount(e.target.value)} className="input !min-h-14 !pl-10 text-2xl font-bold tabular-nums" required />
        </div>
      </Field>
      {quick.length > 0 && (
        <div className="-mt-1 flex flex-wrap gap-2">
          {quick.map((q) => {
            const v = (q.paise / 100).toFixed(2);
            const on = amount === v;
            return (
              <button key={q.en} type="button" onClick={() => setAmount(v)} aria-pressed={on}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition-colors ${on ? "bg-brand-50 text-brand-800 ring-brand-600/30" : "bg-white text-zinc-600 ring-zinc-200 hover:ring-zinc-300"}`}>
                <T en={q.en} hi={q.hi} /> · {inr(q.paise)}
              </button>
            );
          })}
        </div>
      )}
      <fieldset>
        <legend className="label"><T en="Payment mode" hi="भुगतान माध्यम" /></legend>
        <div className="grid grid-cols-3 gap-2">
          {METHODS.map((m) => (
            <label key={m.value} className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-600 ${method === m.value ? "bg-brand-50 text-brand-800 ring-brand-600/40" : "bg-white text-zinc-600 ring-zinc-300 hover:bg-zinc-50"}`}>
              <input type="radio" name="method" value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} className="sr-only" />
              <Icon name={m.icon} className="h-4 w-4" /><T en={m.en} hi={m.hi} />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field en="Date" hi="तारीख"><input name="paidOn" type="date" defaultValue={today} max={today} className="input" required /></Field>
        <Field en="Receipt book no. (optional)" hi="रसीद बुक नंबर"><input name="bookReceiptNo" className="input" maxLength={32} /></Field>
        {method !== "CASH" && (
          <>
            <Field en="UPI / UTR reference" hi="UPI / UTR संदर्भ"><input name="referenceNo" className="input" required maxLength={64} /></Field>
            <Field en="Received in company account" hi="कंपनी खाते में प्राप्त">
              <select name="companyAccountId" className="input" required defaultValue="">
                <Opt value="" disabled en="Select" hi="चुनें" />
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.label} ({a.accountMasked})</option>)}
              </select>
            </Field>
          </>
        )}
      </div>
      <Field en="Payment screenshot / proof (optional for cash)" hi="भुगतान स्क्रीनशॉट"><input name="proof" type="file" accept="image/*,application/pdf" className="input" required={method !== "CASH"} /></Field>
      <Field en="Note" hi="टिप्पणी"><input name="note" className="input" maxLength={300} /></Field>
      <p className="flex items-center gap-2 text-xs text-zinc-500"><Icon name="shield" className="h-4 w-4 text-brand-600" /><T en="Never accept money into a personal account." hi="कभी भी व्यक्तिगत खाते में पैसे न लें।" /></p>
      <FormError error={error} />
      <button className="btn-primary !min-h-12 w-full text-base" disabled={busy}><Icon name="receipt" className="h-5 w-5" />{busy ? <T en="Saving…" hi="सहेजा जा रहा है…" /> : <T en="Save & generate receipt" hi="सहेजें और रसीद बनाएं" />}</button>
    </form>
  );
}

export function CustomerProofForm({ loanId, requestId, suggestedPaise, doneHref }: { loanId: string; requestId: string; suggestedPaise: number; doneHref: string }) {
  const { busy, error, success, run } = useAction();
  const [key] = useState(newKey);
  const today = istDateKey();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        fd.set("loanId", loanId);
        fd.set("requestId", requestId);
        fd.set("idempotencyKey", key);
        run(() => api("/api/payments/customer-proof", { form: fd }), { redirect: doneHref });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field en="Amount paid (₹)" hi="भुगतान राशि"><input name="amount" type="number" step="0.01" min={1} defaultValue={(suggestedPaise / 100).toFixed(2)} className="input" required /></Field>
        <Field en="Date" hi="तारीख"><input name="paidOn" type="date" defaultValue={today} max={today} className="input" required /></Field>
        <Field en="Mode" hi="माध्यम"><select name="method" className="input"><option value="UPI">UPI</option><Opt value="BANK_TRANSFER" en="Bank transfer" hi="बैंक ट्रांसफर" /></select></Field>
        <Field en="UPI / UTR reference" hi="UPI / UTR संदर्भ"><input name="referenceNo" className="input" required maxLength={64} /></Field>
      </div>
      <Field en="Screenshot" hi="स्क्रीनशॉट"><input name="proof" type="file" accept="image/*,application/pdf" className="input" required /></Field>
      <FormError error={error} success={success} />
      <button className="btn-primary w-full" disabled={busy}><T en="Upload proof" hi="प्रमाण भेजें" /></button>
    </form>
  );
}

export function ReviewPaymentButtons({ paymentId }: { paymentId: string }) {
  const { busy, error, run } = useAction();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-success min-h-9 px-3 text-xs" disabled={busy} onClick={() => run(() => api(`/api/payments/${paymentId}/review`, { json: { action: "CONFIRM" } }))}><T en="Confirm" hi="पुष्टि" /></button>
      <button className="btn-danger min-h-9 px-3 text-xs" disabled={busy} onClick={() => { const note = prompt(tr("Reason for rejecting", "अस्वीकार का कारण")) ?? undefined; run(() => api(`/api/payments/${paymentId}/review`, { json: { action: "REJECT", note } })); }}><T en="Reject" hi="अस्वीकार" /></button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </div>
  );
}

/** Admin: correct the date a payment was received on (reason required; audited). */
export function ChangePaymentDate({ paymentId, paidOn }: { paymentId: string; paidOn: Date | string }) {
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const current = istDateKey(new Date(paidOn));
  const [date, setDate] = useState(current);
  const [reason, setReason] = useState("");
  const today = istDateKey();
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
        <Icon name="calendar" className="h-3.5 w-3.5" /><T en="Change date" hi="तारीख बदलें" />
      </button>
    );
  }
  return (
    <form
      className="flex min-w-56 flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => api(`/api/payments/${paymentId}/date`, { json: { paidOn: date, reason } })).then((r) => { if (r) setOpen(false); });
      }}
    >
      <input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className="input !min-h-9 !py-1 text-sm" required aria-label="Received on" />
      <input value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} maxLength={300} required className="input !min-h-9 !py-1 text-sm" placeholder={tr("Reason (e.g. entered on wrong day)", "कारण (जैसे: गलत दिन दर्ज)")} aria-label="Reason" />
      <div className="flex items-center gap-2">
        <button type="submit" disabled={busy || date === current} className="btn-primary !min-h-8 px-3 text-xs"><T en="Save" hi="सेव" /></button>
        <button type="button" onClick={() => { setOpen(false); setDate(current); }} className="text-xs font-semibold text-zinc-500 hover:underline"><T en="Cancel" hi="रद्द" /></button>
      </div>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </form>
  );
}
