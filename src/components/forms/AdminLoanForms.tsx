"use client";
import { useMemo, useState } from "react";
import { api, useAction } from "@/lib/client";
import { computeAprBps, computeTerms, flatRateBps } from "@/lib/loan-calc";
import { LOAN_POLICY, policyViolations, processingFeeBounds, usesTermDays } from "@/lib/policy";
import { inr } from "@/lib/money";
import { Field, FormError } from "../FormBits";
import { MoneyGivenFields, useMoneyGiven, type MoneyGivenInitial } from "./MoneyGivenFields";
import { DisbursementPartsFields, useDisbursementParts } from "./DisbursementParts";
import { RepayAmount } from "../RepayAmount";
import { L, T } from "../T";
import { Opt } from "../Opt";
import { tr, useTr } from "@/lib/lang-client";
import { FREQUENCIES, FREQUENCY_LABELS, type Frequency } from "@/lib/constants";

const CHECKS = [
  { k: "kyc", en: "KYC verified (identity & address match)", hi: "KYC सत्यापित" },
  { k: "affordability", en: "Affordability checked (instalment fits income)", hi: "भुगतान क्षमता जांची" },
  { k: "documents", en: "Documents genuine and complete", hi: "दस्तावेज़ सही और पूरे" },
  { k: "fraud", en: "No fraud flags / duplicates found", hi: "कोई धोखाधड़ी संकेत नहीं" },
] as const;

export function DecisionForm({ loanId, requestedPaise, requestedInstalments, requestedFrequency, requestedTermDays, requestedTotalPaise, requestedProcessingFeePaise, requestedSkipSundays, monthlyIncomePaise, availablePaise }: { loanId: string; requestedPaise: number; requestedInstalments: number | null; requestedFrequency: string; requestedTermDays: number | null; requestedTotalPaise: number | null; requestedProcessingFeePaise: number | null; requestedSkipSundays: boolean; monthlyIncomePaise: number | null; availablePaise: number }) {
  const { busy, error, run } = useAction();
  const [checks, setChecks] = useState({ kyc: false, affordability: false, documents: false, fraud: false });
  const [t, setT] = useState({ principal: String(requestedPaise / 100), totalToCollect: String((requestedTotalPaise ?? Math.round(requestedPaise * 1.2)) / 100), processingFee: String((requestedProcessingFeePaise ?? processingFeeBounds(requestedPaise).defaultPaise) / 100), frequency: (FREQUENCIES as readonly string[]).includes(requestedFrequency) ? requestedFrequency as Frequency : "DAILY", instalmentCount: String(requestedInstalments ?? ""), termDays: String(requestedTermDays ?? 30), skipSundays: requestedSkipSundays });
  const [reason, setReason] = useState("");
  const money = useMoneyGiven({}, t.frequency, Number(t.termDays) || null);
  const netPaise = Math.max(0, Math.round(Number(t.principal) * 100) - Math.round(Number(t.processingFee) * 100)) || 0;
  const moneyOk = !!money.givenOn && money.firstDueDate > money.givenOn && Math.round(Number(money.fromCollections) * 100) <= Math.min(netPaise, availablePaise);

  const preview = useMemo(() => {
    const oneTime = t.frequency === "ONE_TIME";
    const p = Math.round(Number(t.principal) * 100), n = oneTime ? 1 : Number(t.instalmentCount) || 0, c = Math.round(Number(t.totalToCollect) * 100);
    const termDays = usesTermDays(t.frequency) ? Number(t.termDays) : null;
    if (!(p > 0 && n > 0 && c >= p) || (termDays !== null && !(termDays > 0))) return null;
    const terms = { principalPaise: p, totalInterestPaise: c - p, processingFeePaise: Math.round(Number(t.processingFee) * 100), instalmentCount: n, frequency: t.frequency, skipSundays: t.frequency === "DAILY" && t.skipSundays, termDays };
    const violations = policyViolations({ givenPaise: p, collectPaise: c, feePaise: terms.processingFeePaise, instalments: n, frequency: terms.frequency, skipSundays: terms.skipSundays, termDays });
    return { ...computeTerms(terms), apr: computeAprBps(terms) / 100, violations };
  }, [t]);
  const feeRange = Number(t.principal) > 0 ? processingFeeBounds(Math.round(Number(t.principal) * 100)) : null;
  const tenure = LOAN_POLICY.tenure[t.frequency];

  // One-time loans have no monthly instalment; the whole amount falls due on one date.
  const monthlyBurden = preview && t.frequency !== "ONE_TIME" ? preview.instalmentPaise * (t.frequency === "DAILY" ? (t.skipSundays ? 26 : 30) : t.frequency === "CUSTOM" ? 30 / Number(t.termDays) : 4) : 0;
  const set = (k: keyof typeof t) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setT({ ...t, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="label"><T en="Review checklist (optional)" hi="समीक्षा सूची (वैकल्पिक)" /></legend>
        {CHECKS.map((c) => (
          <label key={c.k} className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ring-inset transition-colors ${checks[c.k] ? "bg-brand-50 ring-brand-600/25" : "bg-white ring-zinc-200 hover:bg-zinc-50"}`}>
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={checks[c.k]} onChange={(e) => setChecks({ ...checks, [c.k]: e.target.checked })} />
            <span><T en={c.en} hi={c.hi} /></span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field en="Principal (₹)" hi="मूलधन"><input className="input" type="number" min={1} value={t.principal} onChange={set("principal")} /></Field>
        <Field en="Amount to collect (₹)" hi="वसूली राशि"><input className="input" type="number" min={1} value={t.totalToCollect} onChange={set("totalToCollect")} /></Field>
        <Field en="Processing fee (₹)" hi="प्रोसेसिंग फीस" hint={feeRange ? `${inr(feeRange.minPaise)} – ${inr(feeRange.maxPaise)}` : undefined}><input className="input" type="number" min={0} step="0.01" value={t.processingFee} onChange={set("processingFee")} /></Field>
        <Field en="Frequency" hi="किस्त अवधि">
          <select className="input" value={t.frequency} onChange={set("frequency")}>{FREQUENCIES.map((f) => <Opt key={f} value={f} {...FREQUENCY_LABELS[f]} />)}</select>
        </Field>
        {t.frequency === "ONE_TIME"
          ? <Field en="Repay after (days)" hi="कितने दिन बाद वापसी"><input className="input" type="number" min={LOAN_POLICY.oneTimeDays.min} max={LOAN_POLICY.oneTimeDays.max} value={t.termDays} onChange={set("termDays")} /></Field>
          : <Field en={t.frequency === "WEEKLY" ? "No. of weeks" : t.frequency === "CUSTOM" ? "No. of instalments" : "No. of days"} hi={t.frequency === "WEEKLY" ? "कितने हफ्ते" : t.frequency === "CUSTOM" ? "कितनी किस्तें" : "कितने दिन"}><input className="input" type="number" min={tenure.min} max={tenure.max} value={t.instalmentCount} onChange={set("instalmentCount")} /></Field>}
        {t.frequency === "CUSTOM" && <Field en="Collect every (days)" hi="कितने-कितने दिन पर लेना है"><input className="input" type="number" min={LOAN_POLICY.customDays.min} max={LOAN_POLICY.customDays.max} value={t.termDays} onChange={set("termDays")} /></Field>}
      </div>
      {t.frequency === "DAILY" && (
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={t.skipSundays} onChange={(e) => setT({ ...t, skipSundays: e.target.checked })} /> <T en="No collection on Sundays" hi="रविवार को वसूली नहीं" /></label>
      )}
      {t.frequency === "CUSTOM" && !t.instalmentCount && <p className="text-sm text-amber-700"><T en="Enter the number of instalments to approve." hi="स्वीकृति के लिए किस्तों की संख्या भरें।" /></p>}
      {preview && (
        <div className="grid grid-cols-2 gap-4 rounded-2xl bg-zinc-50 p-4 text-sm ring-1 ring-zinc-900/5 ring-inset sm:grid-cols-4">
          <div><T en="Interest" hi="ब्याज" /><br /><b>{inr(preview.totalInterestPaise)}</b> <span className="text-xs text-zinc-500">({(flatRateBps(Math.round(Number(t.principal) * 100), preview.totalInterestPaise) / 100).toFixed(2)}%)</span></div>
          <div><T en="Customer receives" hi="ग्राहक को मिलेगा" /><br /><b>{inr(Math.round(Number(t.principal) * 100) - Math.round(Number(t.processingFee) * 100))}</b></div>
          <div><T en="Customer repays" hi="ग्राहक चुकाएगा" /><br /><RepayAmount instalmentPaise={preview.instalmentPaise} lastInstalmentPaise={preview.lastInstalmentPaise} frequency={t.frequency} termDays={Number(t.termDays)} /></div>
          <div><T en="Effective APR" hi="प्रभावी वार्षिक दर (APR)" /><br /><b>{preview.apr.toFixed(2)}%</b></div>
          {monthlyIncomePaise && monthlyBurden > 0 ? (
            <div className={`col-span-2 sm:col-span-4 ${monthlyBurden > monthlyIncomePaise * 0.5 ? "text-red-600" : "text-zinc-500"}`}>
              <T en="Monthly repayment" hi="मासिक भुगतान" /> ≈ {inr(monthlyBurden)} = {Math.round((monthlyBurden / monthlyIncomePaise) * 100)}% <T en="of stated income" hi="बताई गई आय का" /> {monthlyBurden > monthlyIncomePaise * 0.5 && <>· <T en="high burden" hi="अधिक बोझ" /></>}
            </div>
          ) : null}
        </div>
      )}
      {preview && preview.violations.length > 0 && (
        <div role="alert" className="space-y-1 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800 ring-1 ring-red-600/15 ring-inset">
          <div className="font-medium"><T en="Outside loan policy — adjust before approving" hi="लोन नीति से बाहर — स्वीकृति से पहले ठीक करें" /></div>
          {preview.violations.map((v) => <div key={v}><L text={v} /></div>)}
        </div>
      )}
      <MoneyGivenFields m={money} netPaise={netPaise} availablePaise={availablePaise} oneTime={t.frequency === "ONE_TIME"} />
      <Field en="Reason / remarks (recorded)" hi="कारण / टिप्पणी"><textarea className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
      <FormError error={error} />
      <div className="flex flex-wrap gap-2">
        <button className="btn-success" disabled={busy || !moneyOk || !preview || preview.violations.length > 0}
          onClick={() => run(() => api(`/api/loans/${loanId}/decision`, { json: { decision: "APPROVE", reason, checklist: checks, givenOn: money.givenOn, firstDueDate: money.firstDueDate, fromCollections: money.fromCollections, terms: { ...t, instalmentCount: t.frequency === "ONE_TIME" ? "1" : t.instalmentCount, termDays: usesTermDays(t.frequency) ? t.termDays : "", skipSundays: t.frequency === "DAILY" && t.skipSundays } } }))}>
          ✓ <T en="Approve" hi="स्वीकृत करें" />
        </button>
        <button className="btn-danger" disabled={busy || reason.trim().length < 3}
          onClick={() => { if (confirm(tr("Reject this application?", "आवेदन अस्वीकार करें?"))) run(() => api(`/api/loans/${loanId}/decision`, { json: { decision: "REJECT", reason, checklist: checks } })); }}>
          ✕ <T en="Reject" hi="अस्वीकार करें" />
        </button>
      </div>
      <p className="text-xs text-zinc-500"><T en="Remarks are needed only to reject." hi="टिप्पणी केवल अस्वीकार करने के लिए ज़रूरी है।" /></p>
    </div>
  );
}

export function DisburseForm({ loanId, netPaise, accounts, frequency, termDays, availablePaise, initial }: { loanId: string; netPaise: number; accounts: { id: string; label: string; accountMasked: string }[]; frequency: Frequency; termDays?: number | null; availablePaise: number; initial: MoneyGivenInitial }) {
  const { busy, error, run } = useAction();
  const money = useMoneyGiven(initial, frequency, termDays ?? null);
  const parts = useDisbursementParts(netPaise);
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); fd.set("parts", parts.json()); run(() => api(`/api/loans/${loanId}/disburse`, { form: fd })); }}>
      <DisbursementPartsFields d={parts} netPaise={netPaise} accounts={accounts} />
      <MoneyGivenFields m={money} netPaise={netPaise} availablePaise={availablePaise} oneTime={frequency === "ONE_TIME"} />
      <Field en="Payment proof / screenshot" hi="भुगतान प्रमाण" hint="You can choose more than one file, up to 5 / एक से ज़्यादा फ़ाइल चुन सकते हैं, अधिकतम 5"><input name="proof" type="file" multiple accept="image/*,application/pdf" className="input" required /></Field>
      {accounts.length === 0 && <p className="text-sm text-red-700"><T en="Add a company account first (Admin → Accounts). Personal accounts are not allowed." hi="पहले कंपनी खाता जोड़ें (एडमिन → कंपनी खाते)। व्यक्तिगत खाते मान्य नहीं हैं।" /></p>}
      <FormError error={error} />
      <button className="btn-primary" disabled={busy || accounts.length === 0 || !parts.ok}><T en="Record disbursement" hi="भुगतान दर्ज करें" /></button>
    </form>
  );
}

export function WriteOffForm({ loanId }: { loanId: string }) {
  const trh = useTr();
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-2">
      <textarea className="input" rows={2} placeholder={trh("Reason for write-off", "बट्टे खाते में डालने का कारण")} value={reason} onChange={(e) => setReason(e.target.value)} />
      <FormError error={error} />
      <button className="btn-danger" disabled={busy || reason.trim().length < 5} onClick={() => { if (confirm(tr("Write off this loan? This is recorded permanently.", "क्या यह लोन बट्टे खाते में डालें? यह स्थायी रूप से दर्ज होगा।"))) run(() => api(`/api/loans/${loanId}/write-off`, { json: { reason } })); }}><T en="Write off" hi="बट्टे खाते डालें" /></button>
    </div>
  );
}

export function RevealButton({ customerId, field, label }: { customerId: string; field: "aadhaar" | "pan" | "bankAccount"; label: string }) {
  const [value, setValue] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (value) return <span className="font-mono">{value} <button className="link text-xs" onClick={() => setValue(null)}><T en="hide" hi="छुपाएं" /></button></span>;
  return (
    <span>
      <button className="link text-xs" onClick={async () => {
        const reason = prompt(tr(`Reason for viewing full ${label} (audited)`, `पूरा ${label} देखने का कारण (ऑडिट होगा)`));
        if (!reason || reason.trim().length < 5) return;
        try {
          const r = await api<{ value: string }>(`/api/customers/${customerId}/reveal`, { json: { field, reason } });
          setValue(r.value);
          setTimeout(() => setValue(null), 30_000);
        } catch (e) { setErr(e instanceof Error ? e.message : "Error"); }
      }}><T en="Reveal (audited)" hi="पूरा देखें (ऑडिट)" /></button>
      {err && <span className="ml-1 text-xs text-red-700">{err}</span>}
    </span>
  );
}

export function AssignCollectorForm({ customerId, current, collectors }: { customerId: string; current: string; collectors: { id: string; name: string }[] }) {
  const { busy, error, success, run } = useAction();
  // The current holder may be the admin (no collector chosen at registration) or a disabled collector.
  const listed = collectors.some((c) => c.id === current);
  const [val, setVal] = useState(listed ? current : "");
  return (
    <div className="flex flex-wrap items-end gap-2">
      <select className="input w-auto" value={val} onChange={(e) => setVal(e.target.value)}>
        {!listed && <Opt value="" disabled en="Select" hi="चुनें" />}
        {collectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <button className="btn-secondary" disabled={busy || !val || val === current} onClick={() => run(() => api(`/api/customers/${customerId}/assign`, { json: { collectorId: val } }), { message: "Reassigned" })}><T en="Reassign" hi="बदलें" /></button>
      <FormError error={error} success={success} />
    </div>
  );
}

export function DeleteDocButton({ docId }: { docId: string }) {
  const { busy, run } = useAction();
  return (
    <button className="text-xs text-red-700 hover:underline" disabled={busy} onClick={() => {
      const reason = prompt(tr("Reason for deleting this document (audited)", "दस्तावेज़ हटाने का कारण (ऑडिट होगा)"));
      if (reason && reason.trim().length >= 5) run(() => api(`/api/documents/${docId}`, { method: "DELETE", json: { reason } }));
    }}><T en="Delete" hi="हटाएं" /></button>
  );
}
