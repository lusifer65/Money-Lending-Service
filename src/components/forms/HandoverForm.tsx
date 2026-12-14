"use client";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import { inr, istDateKey } from "@/lib/money";
import { tr } from "@/lib/lang-client";
import { FormError, Req } from "../FormBits";
import { Icon } from "../Icon";
import { T } from "../T";
import { QuickDialog } from "./TodayActions";

const METHODS = [
  { value: "CASH", en: "Cash", hi: "नकद" },
  { value: "UPI", en: "UPI", hi: "UPI" },
  { value: "BANK_TRANSFER", en: "Bank", hi: "बैंक" },
] as const;

/** Admin: "Mark received" — cash handed over by a collector. */
export function HandoverButton({ collectorId, collectorName, inHandPaise }: { collectorId: string; collectorName: string; inHandPaise: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={inHandPaise <= 0} onClick={() => setOpen(true)}
        className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-700 px-3.5 text-xs font-semibold text-white shadow-sm hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 disabled:shadow-none">
        <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.4} /><T en="Mark received" hi="प्राप्त दर्ज करें" />
      </button>
      <QuickDialog open={open} onClose={() => setOpen(false)} title={tr("Cash received from collector", "कलेक्टर से पैसे मिले")} sub={collectorName}>
        {open && <HandoverForm collectorId={collectorId} inHandPaise={inHandPaise} onDone={() => setOpen(false)} />}
      </QuickDialog>
    </>
  );
}

function HandoverForm({ collectorId, inHandPaise, onDone }: { collectorId: string; inHandPaise: number; onDone: () => void }) {
  const { busy, error, run } = useAction();
  const [amount, setAmount] = useState((inHandPaise / 100).toFixed(2));
  const [method, setMethod] = useState<string>("CASH");
  const [key] = useState(() => crypto.randomUUID()); // double taps can't record it twice
  const today = istDateKey();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(() => api("/api/handovers", {
          json: { collectorId, amount, receivedOn: fd.get("receivedOn"), method, referenceNo: fd.get("referenceNo") ?? "", note: fd.get("note") ?? "", idempotencyKey: key },
        })).then((r) => { if (r) onDone(); });
      }}
    >
      <label className="block">
        <span className="label"><T en="Amount received (₹)" hi="मिली राशि (₹)" /><Req /></span>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-xl font-semibold text-zinc-400">₹</span>
          <input type="number" inputMode="decimal" step="0.01" min={1} max={inHandPaise / 100} value={amount} onChange={(e) => setAmount(e.target.value)}
            className="input !min-h-14 !pl-10 text-2xl font-bold tabular-nums" required autoFocus />
        </div>
        <span className="mt-1 block text-xs text-zinc-500"><T en="Cash with collector" hi="कलेक्टर के पास नकद" />: <b>{inr(inHandPaise)}</b></span>
      </label>
      <fieldset>
        <legend className="label"><T en="How was it given?" hi="कैसे दिया?" /></legend>
        <div className="grid grid-cols-3 gap-2">
          {METHODS.map((m) => (
            <label key={m.value} className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl text-sm font-semibold ring-1 ring-inset ${method === m.value ? "bg-brand-50 text-brand-800 ring-brand-600/40" : "bg-white text-zinc-600 ring-zinc-300"}`}>
              <input type="radio" name="method" value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} className="sr-only" />
              <T en={m.en} hi={m.hi} />
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label"><T en="Date" hi="तारीख" /><Req /></span>
          <input name="receivedOn" type="date" defaultValue={today} max={today} className="input" required />
        </label>
        {method !== "CASH" && (
          <label className="block">
            <span className="label"><T en="UPI / UTR reference" hi="UPI / UTR संदर्भ" /><Req /></span>
            <input name="referenceNo" className="input" maxLength={64} required />
          </label>
        )}
      </div>
      <label className="block">
        <span className="label"><T en="Note (optional)" hi="नोट (वैकल्पिक)" /></span>
        <input name="note" className="input" maxLength={300} />
      </label>
      <FormError error={error} />
      <button type="submit" disabled={busy} className="btn-primary w-full !min-h-12">
        {busy ? <T en="Saving…" hi="सेव हो रहा है…" /> : <T en="Save" hi="सेव करें" />}
      </button>
    </form>
  );
}
