"use client";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import { inr } from "@/lib/money";
import { Field, FormError } from "../FormBits";
import { T } from "../T";

/** Commission paid to the collector for this loan: shows the amount, admin changes it with a button. */
export function CommissionForm({ loanId, commissionPaise, collectorName }: { loanId: string; commissionPaise: number; collectorName: string }) {
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  if (!open) return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <div className="text-xs font-medium text-zinc-500"><T en="Paid to" hi="किसे दिया" /> {collectorName}</div>
        <div className="text-xl font-bold tabular-nums">{inr(commissionPaise)}</div>
      </div>
      <button type="button" className="btn-secondary" onClick={() => { setAmount(String(commissionPaise / 100)); setOpen(true); }}>
        {commissionPaise > 0 ? <T en="Change commission" hi="कमीशन बदलें" /> : <T en="Add commission" hi="कमीशन जोड़ें" />}
      </button>
    </div>
  );
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/api/loans/${loanId}/commission`, { json: { amount } }); setOpen(false); }); }}>
      <Field en="Commission (₹)" hi="कमीशन (₹)" hint="Total for this loan. Enter 0 to remove it. / इस लोन का कुल कमीशन। हटाने के लिए 0 भरें।">
        <input className="input" type="number" inputMode="decimal" min={0} step="0.01" required autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <FormError error={error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={busy}><T en="Save" hi="सेव करें" /></button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => setOpen(false)}><T en="Cancel" hi="रद्द करें" /></button>
      </div>
    </form>
  );
}
