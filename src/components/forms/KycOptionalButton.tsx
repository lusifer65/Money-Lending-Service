"use client";
import { api, useAction } from "@/lib/client";
import { tr } from "@/lib/lang-client";
import { T } from "../T";

/** Admin: make one required KYC document optional for this customer, or required again. */
export function KycOptionalButton({ customerId, type, optional }: { customerId: string; type: string; optional: boolean }) {
  const { busy, error, run } = useAction();
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button" disabled={busy}
        onClick={() => {
          if (!optional && !confirm(tr("Make this document optional for this customer?", "इस ग्राहक के लिए यह दस्तावेज़ वैकल्पिक करें?"))) return;
          run(() => api(`/api/customers/${customerId}/kyc-optional`, { json: { type, optional: !optional } }));
        }}
        className="text-xs font-semibold text-brand-700 hover:underline disabled:opacity-50"
      >
        {optional ? <T en="Make required" hi="ज़रूरी करें" /> : <T en="Make optional" hi="वैकल्पिक करें" />}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
