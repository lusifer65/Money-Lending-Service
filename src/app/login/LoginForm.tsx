"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { safeNext } from "@/lib/redirects";
import { Field, FormError } from "@/components/FormBits";
import { T } from "@/components/T";
import { Icon } from "@/components/Icon";

type Tab = "customer" | "staff";

const digits = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

function MobileInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field en="Mobile number" hi="मोबाइल नंबर">
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center border-r border-zinc-200 pr-3 pl-3.5 text-zinc-500">+91</span>
        <input className="input !pl-16 tracking-wide" placeholder="XXXXX XXXXX" inputMode="numeric" autoComplete="tel-national" maxLength={10} required value={value} onChange={(e) => onChange(digits(e.target.value, 10))} />
      </div>
    </Field>
  );
}

function PasswordInput({ en, hi, value, onChange, autoComplete, hint }: { en: string; hi: string; value: string; onChange: (v: string) => void; autoComplete: string; hint?: string }) {
  const [show, setShow] = useState(false);
  return (
    <Field en={en} hi={hi} hint={hint}>
      <div className="relative">
        <input className="input !pr-12" type={show ? "text" : "password"} autoComplete={autoComplete} maxLength={128} required value={value} onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-xs font-semibold text-zinc-500 hover:text-zinc-900">
          {show ? <T en="Hide" hi="छिपाएं" /> : <T en="Show" hi="दिखाएं" />}
        </button>
      </div>
    </Field>
  );
}

function GoogleButton() {
  return (
    <a href="/api/auth/google/start?mode=login" className="btn-secondary w-full">
      <svg aria-hidden viewBox="0 0 48 48" className="h-5 w-5"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
      <T en="Continue with Google" hi="Google से जारी रखें" />
    </a>
  );
}

export function LoginForm({ next, googleEnabled = false }: { next?: string; googleEnabled?: boolean }) {
  // After login, return to the page that asked for it (only if it is inside this user's area).
  const goHome = (home: string) => { window.location.replace(safeNext(next, home) ?? home); };
  const [tab, setTab] = useState<Tab>("staff");
  const [setup, setSetup] = useState(false); // customer: first time / forgot password
  const [mobile, setMobile] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [code, setCode] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Error"); } finally { setBusy(false); }
  }

  const customerLogin = () => go(async () => {
    const r = await api<{ redirect: string }>("/api/auth/customer/login", { json: { mobile, password: pw } });
    goHome(r.redirect);
  }).finally(() => setPw(""));

  const customerSetup = () => go(async () => {
    if (pw !== pw2) throw new Error("Passwords do not match / दोनों पासवर्ड एक जैसे नहीं हैं");
    const r = await api<{ redirect: string }>("/api/auth/customer/setup", { json: { mobile, code, password: pw } });
    goHome(r.redirect);
  });

  const staffLogin = () => go(async () => {
    const r = await api<{ redirect: string }>("/api/auth/staff/login", { json: { identifier, password } });
    setPassword("");
    goHome(r.redirect);
  });

  const switchSetup = (on: boolean) => { setSetup(on); setError(null); setPw(""); setPw2(""); setCode(""); };

  return (
    <div>
      <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1" role="tablist">
        {(["staff", "customer"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setError(null); }}
            className={`rounded-lg py-2 text-sm font-semibold transition-all ${tab === t ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-900"}`}>
            {t === "customer" ? <T en="Customer" hi="ग्राहक" /> : <T en="Staff" hi="स्टाफ" />}
          </button>
        ))}
      </div>

      {tab === "customer" && !setup && (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); customerLogin(); }}>
          <MobileInput value={mobile} onChange={setMobile} />
          <PasswordInput en="Password" hi="पासवर्ड" value={pw} onChange={setPw} autoComplete="current-password" />
          <FormError error={error} />
          <button className="btn-primary w-full" disabled={busy || mobile.length !== 10 || !pw}><T en="Login" hi="लॉगिन" /></button>
          <button type="button" className="w-full text-center text-sm font-semibold text-brand-700 hover:underline" onClick={() => switchSetup(true)}>
            <T en="First time or forgot password?" hi="पहली बार या पासवर्ड भूल गए?" />
          </button>
          {googleEnabled && (
            <>
              <div className="flex items-center gap-3 text-xs text-zinc-400" aria-hidden><span className="h-px flex-1 bg-zinc-200" /><T en="or" hi="या" /><span className="h-px flex-1 bg-zinc-200" /></div>
              <GoogleButton />
              <p className="-mt-2 text-center text-xs text-zinc-500"><T en="Works after you connect Google from your profile." hi="प्रोफ़ाइल से Google जोड़ने के बाद काम करेगा।" /></p>
            </>
          )}
        </form>
      )}

      {tab === "customer" && setup && (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); customerSetup(); }}>
          <div className="flex items-start gap-3 rounded-xl bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-600/15 ring-inset">
            <Icon name="shield" className="mt-0.5 h-5 w-5 text-brand-600" />
            <T en="Enter the setup code you were given, then choose your own password." hi="आपको मिला सेटअप कोड डालें, फिर अपना पासवर्ड खुद बनाएं।" />
          </div>
          <MobileInput value={mobile} onChange={setMobile} />
          <Field en="Setup code" hi="सेटअप कोड">
            <input className="input text-center font-mono text-lg font-semibold uppercase tracking-[0.25em]" placeholder="XXXX-XXXX" autoComplete="one-time-code" autoCapitalize="characters" maxLength={9} required value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} />
          </Field>
          <PasswordInput en="New password" hi="नया पासवर्ड" value={pw} onChange={setPw} autoComplete="new-password" hint="At least 8 characters, with a letter and a number / कम से कम 8 अक्षर, एक अक्षर और एक अंक" />
          <PasswordInput en="Enter the password again" hi="पासवर्ड दोबारा डालें" value={pw2} onChange={setPw2} autoComplete="new-password" />
          <FormError error={error} />
          <button className="btn-primary w-full" disabled={busy || mobile.length !== 10 || code.replace(/-/g, "").length !== 8 || pw.length < 8 || !pw2}><T en="Set password & login" hi="पासवर्ड बनाएं और लॉगिन करें" /></button>
          <button type="button" className="btn-ghost w-full" onClick={() => switchSetup(false)}><Icon name="arrowLeft" className="h-4 w-4" /><T en="Back to login" hi="लॉगिन पर वापस" /></button>
        </form>
      )}

      {tab === "staff" && (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); staffLogin(); }}>
          <Field en="Mobile or email" hi="मोबाइल या ईमेल">
            <input className="input" autoComplete="username" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
          </Field>
          <Field en="Password" hi="पासवर्ड">
            <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <FormError error={error} />
          <button className="btn-primary w-full" disabled={busy}><T en="Login" hi="लॉगिन" /></button>
          <p className="text-center text-xs text-zinc-500"><T en="Forgot password? Ask your admin to reset it." hi="पासवर्ड भूल गए? एडमिन से रीसेट कराएं।" /></p>
        </form>
      )}
    </div>
  );
}
