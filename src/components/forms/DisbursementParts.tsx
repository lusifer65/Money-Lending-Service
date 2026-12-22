"use client";
import { useState } from "react";
import { inr } from "@/lib/money";
import { MAX_DISBURSEMENT_PARTS } from "@/lib/constants";
import { Field } from "../FormBits";
import { Opt } from "../Opt";
import { T } from "../T";

type Part = { key: number; amount: string; mode: string; companyAccountId: string; reference: string };
const blank = (key: number): Part => ({ key, amount: "", mode: "UPI", companyAccountId: "", reference: "" });
const paise = (s: string) => Math.round(Number(s) * 100) || 0;

/** The transfers that make up one disbursement. The last one is always whatever is left, so the total always matches. */
export function useDisbursementParts(netPaise: number) {
  const [parts, setParts] = useState<Part[]>([blank(0)]);
  const lastPaise = netPaise - parts.slice(0, -1).reduce((s, p) => s + paise(p.amount), 0);
  const amountOf = (i: number) => (i === parts.length - 1 ? lastPaise : paise(parts[i].amount));
  return {
    parts, lastPaise, amountOf,
    ok: parts.every((_, i) => amountOf(i) > 0),
    set: (i: number, patch: Partial<Part>) => setParts((all) => all.map((p, j) => (j === i ? { ...p, ...patch } : p))),
    add: () => setParts((all) => [...all, blank(Math.max(...all.map((p) => p.key)) + 1)]),
    remove: (i: number) => setParts((all) => all.filter((_, j) => j !== i)),
    json: () => JSON.stringify(parts.map((p, i) => ({ amount: amountOf(i) / 100, mode: p.mode, companyAccountId: p.companyAccountId, reference: p.reference }))),
  };
}

export function DisbursementPartsFields({ d, netPaise, accounts }: { d: ReturnType<typeof useDisbursementParts>; netPaise: number; accounts: { id: string; label: string; accountMasked: string }[] }) {
  const many = d.parts.length > 1;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-zinc-500"><T en="Total to give customer" hi="ग्राहक को कुल देना है" /></span><b className="text-base tabular-nums">{inr(netPaise)}</b>
      </div>
      {d.parts.map((p, i) => {
        const last = i === d.parts.length - 1;
        return (
          <fieldset key={p.key} className={many ? "rounded-2xl p-3 ring-1 ring-zinc-200 ring-inset" : ""}>
            {many && (
              <div className="mb-2 flex items-center justify-between text-sm font-semibold">
                <T en={`Payment ${i + 1}`} hi={`भुगतान ${i + 1}`} />
                <button type="button" className="text-xs font-medium text-red-700 hover:underline" onClick={() => d.remove(i)}><T en="Remove" hi="हटाएं" /></button>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {last
                ? <Field en="Amount (₹)" hi="राशि (₹)" hint={many ? "Remaining amount, fills itself / बची राशि, अपने आप भरती है" : "Principal minus processing fee / मूलधन - फीस"}><input className="input bg-zinc-50" value={(d.lastPaise / 100).toFixed(2)} readOnly /></Field>
                : <Field en="Amount (₹)" hi="राशि (₹)"><input className="input" type="number" inputMode="decimal" min={0.01} step="0.01" value={p.amount} onChange={(e) => d.set(i, { amount: e.target.value })} required /></Field>}
              <Field en="Mode" hi="माध्यम"><select className="input" value={p.mode} onChange={(e) => d.set(i, { mode: e.target.value })}><option value="UPI">UPI</option><Opt value="BANK_TRANSFER" en="Bank transfer" hi="बैंक ट्रांसफर" /><Opt value="CHEQUE" en="Cheque" hi="चेक" /></select></Field>
              <Field en="Paid from company account" hi="कंपनी खाता">
                <select className="input" required value={p.companyAccountId} onChange={(e) => d.set(i, { companyAccountId: e.target.value })}>
                  <Opt value="" disabled en="Select" hi="चुनें" />
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.label} ({a.accountMasked})</option>)}
                </select>
              </Field>
              <Field en="UTR / transaction ref" hi="UTR / संदर्भ संख्या"><input className="input" required minLength={4} maxLength={64} value={p.reference} onChange={(e) => d.set(i, { reference: e.target.value })} /></Field>
            </div>
          </fieldset>
        );
      })}
      {many && d.lastPaise <= 0 && <p role="alert" className="text-sm text-red-700"><T en={`The payments must add up to ${inr(netPaise)}`} hi={`सभी भुगतान मिलाकर ${inr(netPaise)} होने चाहिए`} /></p>}
      {d.parts.length < MAX_DISBURSEMENT_PARTS && <button type="button" className="btn-secondary" onClick={d.add}>+ <T en="Paid from another account too" hi="दूसरे खाते से भी दिया" /></button>}
    </div>
  );
}
