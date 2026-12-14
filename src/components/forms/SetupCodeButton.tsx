"use client";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import { fmtDateTime } from "@/lib/money";
import { tr } from "@/lib/lang-client";
import { FormError } from "../FormBits";
import { Icon } from "../Icon";
import { T } from "../T";

/** Generates a one-time login setup code and shows it once, to hand to the customer in person. */
export function SetupCodeButton({ customerId, hasPassword }: { customerId: string; hasPassword: boolean }) {
  const { busy, error, run } = useAction();
  const [issued, setIssued] = useState<{ code: string; expiresAt: string } | null>(null);
  const generate = () => {
    if (hasPassword && !confirm(tr("The customer already has a password. A new code lets them set a new one. Continue?", "ग्राहक का पासवर्ड पहले से है। नया कोड देने पर वे नया पासवर्ड बना सकेंगे। जारी रखें?"))) return;
    run(() => api<{ code: string; expiresAt: string }>(`/api/customers/${customerId}/login-setup`, { method: "POST" })).then((r) => { if (r) setIssued(r); });
  };
  if (issued) {
    return (
      <div className="space-y-3">
        <div className="rounded-2xl bg-brand-50 p-4 text-center ring-1 ring-brand-600/20 ring-inset">
          <div className="text-xs font-medium text-brand-800"><T en="Setup code — show this to the customer" hi="सेटअप कोड — ग्राहक को दिखाएं" /></div>
          <div className="mt-1 font-mono text-3xl font-bold tracking-[0.2em] text-brand-900 select-all">{issued.code}</div>
          <div className="mt-1 text-xs text-brand-800"><T en="Valid once, until" hi="एक बार, इस समय तक मान्य" /> {fmtDateTime(new Date(issued.expiresAt))}</div>
        </div>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-600">
          <li><T en="Customer opens the app and taps “First time or forgot password?”." hi="ग्राहक ऐप खोलकर “पहली बार या पासवर्ड भूल गए?” दबाएं।" /></li>
          <li><T en="They enter their mobile number and this code." hi="वे अपना मोबाइल नंबर और यह कोड डालें।" /></li>
          <li><T en="They choose their own password. Never ask for or note their password." hi="वे अपना पासवर्ड खुद चुनें। उनका पासवर्ड कभी न पूछें।" /></li>
        </ol>
        <button type="button" className="btn-ghost" onClick={() => setIssued(null)}><T en="Done" hi="हो गया" /></button>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <button type="button" className="btn-secondary" disabled={busy} onClick={generate}>
        <Icon name="shield" className="h-4 w-4" />
        {hasPassword ? <T en="Reset password (new setup code)" hi="पासवर्ड रीसेट (नया सेटअप कोड)" /> : <T en="Generate setup code" hi="सेटअप कोड बनाएं" />}
      </button>
      <FormError error={error} />
    </div>
  );
}
