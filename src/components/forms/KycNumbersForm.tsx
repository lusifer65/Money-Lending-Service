"use client";
import { api, useAction } from "@/lib/client";
import { Field, FormError } from "../FormBits";
import { T } from "../T";

/** Adds missing KYC numbers (collectors can add, but not overwrite). */
export function KycNumbersForm({ customerId, need }: { customerId: string; need: { hasAadhaar: boolean; hasPan: boolean; hasBank: boolean } }) {
  const { busy, error, run } = useAction();
  return (
    <details>
      <summary className="cursor-pointer text-sm text-zinc-900 underline decoration-zinc-300 underline-offset-4"><T en="Add missing KYC details" hi="अधूरी KYC जानकारी जोड़ें" /></summary>
      <form className="mt-3 space-y-3" onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries([...new FormData(e.currentTarget).entries()].filter(([, v]) => String(v).trim() !== ""));
        run(() => api(`/api/customers/${customerId}`, { method: "PATCH", json: body }));
      }}>
        {!need.hasAadhaar && <Field en="Aadhaar number" hi="आधार नंबर" hint="12 digits, numbers only / केवल 12 अंक"><input name="aadhaar" className="input tabular-nums" inputMode="numeric" pattern="[2-9][0-9]{11}" maxLength={12} autoComplete="off" onInput={(e) => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, ""); }} /></Field>}
        {!need.hasPan && <Field en="PAN" hi="पैन"><input name="pan" className="input uppercase" maxLength={10} autoComplete="off" /></Field>}
        {!need.hasBank && (
          <>
            <Field en="Bank account number" hi="खाता संख्या"><input name="bankAccount" className="input" inputMode="numeric" maxLength={18} autoComplete="off" /></Field>
            <Field en="IFSC" hi="IFSC"><input name="bankIfsc" className="input uppercase" maxLength={11} /></Field>
            <Field en="Bank name" hi="बैंक"><input name="bankName" className="input" /></Field>
          </>
        )}
        <FormError error={error} />
        <button className="btn-primary" disabled={busy}><T en="Save" hi="सहेजें" /></button>
      </form>
    </details>
  );
}
