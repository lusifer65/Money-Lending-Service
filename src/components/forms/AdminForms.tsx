"use client";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import { Field, FormError } from "../FormBits";
import { T } from "../T";
import { tr, useTr } from "@/lib/lang-client";
import { Opt } from "../Opt";

export function CollectorForm() {
  const { busy, error, success, run } = useAction();
  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      run(() => api("/api/collectors", { json: Object.fromEntries(new FormData(form).entries()) }), { message: "Collector created / कलेक्टर बनाया गया" }).then((r) => r && form.reset());
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field en="Name" hi="नाम"><input name="name" className="input" required /></Field>
        <Field en="Mobile" hi="मोबाइल"><input name="mobile" className="input" inputMode="numeric" maxLength={10} required /></Field>
        <Field en="Email (optional)" hi="ईमेल"><input name="email" type="email" className="input" /></Field>
        <Field en="Initial password" hi="पासवर्ड" hint="10+ chars, upper, lower, number"><input name="password" type="password" autoComplete="new-password" className="input" required minLength={10} /></Field>
      </div>
      <FormError error={error} success={success} />
      <button className="btn-primary" disabled={busy}><T en="Create collector" hi="कलेक्टर बनाएं" /></button>
    </form>
  );
}

export function CollectorActions({ id, status, name, mobile, email }: { id: string; status: string; name: string; mobile: string; email: string | null }) {
  const { busy, error, run } = useAction();
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <form className="space-y-2" onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.currentTarget).entries());
        run(() => api(`/api/collectors/${id}`, { method: "PATCH", json: body })).then((r) => r !== undefined && setEditing(false));
      }}>
        <input name="name" defaultValue={name} className="input" required />
        <input name="mobile" defaultValue={mobile} className="input" required />
        <input name="email" defaultValue={email ?? ""} className="input" placeholder="email" />
        <input name="password" type="password" className="input" placeholder="New password (optional)" autoComplete="new-password" />
        <FormError error={error} />
        <div className="flex gap-2"><button className="btn-primary min-h-9 text-xs" disabled={busy}><T en="Save" hi="सहेजें" /></button><button type="button" className="btn-secondary min-h-9 text-xs" onClick={() => setEditing(false)}><T en="Cancel" hi="रद्द करें" /></button></div>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <button className="btn-secondary min-h-9 px-3 text-xs" onClick={() => setEditing(true)}><T en="Edit" hi="बदलें" /></button>
      {status === "ACTIVE" ? (
        <button className="btn-danger min-h-9 px-3 text-xs" disabled={busy} onClick={() => { if (confirm(tr(`Block ${name}? They will be signed out immediately.`, `${name} को ब्लॉक करें? उन्हें तुरंत लॉगआउट कर दिया जाएगा।`))) run(() => api(`/api/collectors/${id}`, { method: "PATCH", json: { status: "DISABLED" } })); }}><T en="Block" hi="ब्लॉक" /></button>
      ) : (
        <button className="btn-success min-h-9 px-3 text-xs" disabled={busy} onClick={() => run(() => api(`/api/collectors/${id}`, { method: "PATCH", json: { status: "ACTIVE" } }))}><T en="Unblock" hi="अनब्लॉक" /></button>
      )}
      {error && <span className="text-xs text-red-700">{error}</span>}
    </div>
  );
}

export function CompanyAccountForm() {
  const { busy, error, run } = useAction();
  return (
    <form className="grid gap-3 sm:grid-cols-4 sm:items-end" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      run(() => api("/api/company-accounts", { json: Object.fromEntries(new FormData(form).entries()) })).then((r) => r && form.reset());
    }}>
      <Field en="Label" hi="नाम"><input name="label" className="input" placeholder="HDFC Current A/c" required /></Field>
      <Field en="Type" hi="प्रकार"><select name="type" className="input"><Opt value="BANK" en="Bank" hi="बैंक" /><option value="UPI">UPI</option></select></Field>
      <Field en="Masked account / UPI ID" hi="खाता"><input name="accountMasked" className="input" placeholder="XXXX4321 or company@upi" required /></Field>
      <button className="btn-primary" disabled={busy}><T en="Add" hi="जोड़ें" /></button>
      <div className="sm:col-span-4"><FormError error={error} /></div>
    </form>
  );
}

export function AccountToggle({ id, active }: { id: string; active: boolean }) {
  const { busy, run } = useAction();
  return <button className="btn-secondary min-h-9 px-3 text-xs" disabled={busy} onClick={() => run(() => api(`/api/company-accounts/${id}`, { method: "PATCH", json: { active: !active } }))}>{active ? "Deactivate" : "Activate"}</button>;
}

export function GrievanceForm() {
  const { busy, error, success, run } = useAction();
  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const form = e.currentTarget;
      run(() => api("/api/grievances", { json: Object.fromEntries(new FormData(form).entries()) }), { message: "Complaint registered. We will respond soon. / शिकायत दर्ज हुई।" }).then((r) => r && form.reset());
    }}>
      <Field en="Subject" hi="विषय"><input name="subject" className="input" required maxLength={120} /></Field>
      <Field en="Describe your issue" hi="अपनी समस्या लिखें"><textarea name="message" className="input" rows={4} required minLength={10} maxLength={2000} /></Field>
      <FormError error={error} success={success} />
      <button className="btn-primary" disabled={busy}><T en="Submit" hi="भेजें" /></button>
    </form>
  );
}

export function ResolveGrievanceForm({ id }: { id: string }) {
  const trh = useTr();
  const { busy, error, run } = useAction();
  const [text, setText] = useState("");
  return (
    <div className="mt-2 space-y-2">
      <textarea className="input" rows={2} placeholder={trh("Response to customer", "ग्राहक को जवाब")} value={text} onChange={(e) => setText(e.target.value)} />
      <FormError error={error} />
      <button className="btn-primary min-h-9 text-xs" disabled={busy || text.trim().length < 3} onClick={() => run(() => api(`/api/grievances/${id}`, { method: "PATCH", json: { response: text } }))}><T en="Resolve" hi="समाधान" /></button>
    </div>
  );
}
