"use client";
import { api, useAction } from "@/lib/client";
import { Field, FormError } from "../FormBits";
import { T } from "../T";
import { AddressFields, OccupationPicker } from "./CustomerFields";

/** Admin fills in contact details skipped at registration. Adding a mobile also creates the customer's login. */
export function MissingDetailsForm({ customerId, need }: { customerId: string; need: { mobile: boolean; address: boolean; occupation: boolean } }) {
  const { busy, error, run } = useAction();
  return (
    <details>
      <summary className="cursor-pointer text-sm text-zinc-900 underline decoration-zinc-300 underline-offset-4"><T en="Add missing details" hi="अधूरी जानकारी जोड़ें" /></summary>
      <form className="mt-3 space-y-4" onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries([...new FormData(e.currentTarget).entries()].filter(([, v]) => String(v).trim() !== ""));
        run(() => api(`/api/customers/${customerId}`, { method: "PATCH", json: body }));
      }}>
        {need.mobile && <Field en="Mobile" hi="मोबाइल"><input name="mobile" className="input" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} onInput={(e) => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, ""); }} /></Field>}
        {need.occupation && <OccupationPicker req={false} />}
        {need.address && <AddressFields req={false} />}
        <FormError error={error} />
        <button className="btn-primary" disabled={busy}><T en="Save" hi="सहेजें" /></button>
      </form>
    </details>
  );
}
