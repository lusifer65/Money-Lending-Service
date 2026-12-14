"use client";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import { tr } from "@/lib/lang-client";
import { Field, FormError } from "../FormBits";
import { Icon } from "../Icon";
import { T } from "../T";

/** Customer: change password, connect / disconnect Google sign-in. */
export function LoginSecurity({ googleEnabled, googleLinked, googleEmail }: { googleEnabled: boolean; googleLinked: boolean; googleEmail: string | null }) {
  const pwd = useAction();
  const g = useAction();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [next2, setNext2] = useState("");
  const [localErr, setLocalErr] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      {googleEnabled && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-sm font-bold text-zinc-700">G</span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">Google</div>
            <div className="truncate text-xs text-zinc-500">
              {googleLinked ? <>{googleEmail ?? <T en="Connected" hi="जुड़ा है" />}</> : <T en="Not connected — connect to log in with one tap" hi="नहीं जुड़ा — एक टैप लॉगिन के लिए जोड़ें" />}
            </div>
          </div>
          {googleLinked ? (
            <button type="button" className="btn-ghost text-red-700" disabled={g.busy}
              onClick={() => { if (confirm(tr("Disconnect Google? You can still log in with mobile and password.", "Google हटाएं? आप मोबाइल और पासवर्ड से लॉगिन कर सकेंगे।"))) g.run(() => api("/api/auth/google/unlink", { method: "POST" })); }}>
              <T en="Disconnect" hi="हटाएं" />
            </button>
          ) : (
            <a href="/api/auth/google/start?mode=link" className="btn-secondary"><T en="Connect Google" hi="Google जोड़ें" /></a>
          )}
          <div className="w-full"><FormError error={g.error} /></div>
        </div>
      )}

      <div className={googleEnabled ? "border-t border-zinc-100 pt-5" : ""}>
        {!open ? (
          <button type="button" className="btn-secondary" onClick={() => setOpen(true)}><Icon name="shield" className="h-4 w-4" /><T en="Change password" hi="पासवर्ड बदलें" /></button>
        ) : (
          <form className="space-y-4" onSubmit={(e) => {
            e.preventDefault();
            setLocalErr(null);
            if (next !== next2) { setLocalErr("Passwords do not match / दोनों पासवर्ड एक जैसे नहीं हैं"); return; }
            pwd.run(() => api("/api/auth/customer/password", { method: "POST", json: { current, password: next } }), { message: "Password changed. Other devices were signed out. / पासवर्ड बदल गया।" })
              .then((r) => { if (r) { setCurrent(""); setNext(""); setNext2(""); setOpen(false); } });
          }}>
            <Field en="Current password" hi="मौजूदा पासवर्ड"><input className="input" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
            <Field en="New password" hi="नया पासवर्ड" hint="At least 8 characters, with a letter and a number / कम से कम 8 अक्षर, एक अक्षर और एक अंक">
              <input className="input" type="password" autoComplete="new-password" minLength={8} required value={next} onChange={(e) => setNext(e.target.value)} />
            </Field>
            <Field en="New password again" hi="नया पासवर्ड दोबारा"><input className="input" type="password" autoComplete="new-password" required value={next2} onChange={(e) => setNext2(e.target.value)} /></Field>
            <FormError error={localErr ?? pwd.error} />
            <div className="flex gap-2">
              <button className="btn-primary" disabled={pwd.busy}><T en="Save password" hi="पासवर्ड सहेजें" /></button>
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}><T en="Cancel" hi="रद्द करें" /></button>
            </div>
          </form>
        )}
        <div className="mt-3"><FormError success={pwd.success} /></div>
      </div>
    </div>
  );
}
