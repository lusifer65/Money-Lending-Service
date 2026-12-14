"use client";
import { useMemo, useState } from "react";
import { api, useAction } from "@/lib/client";
import { useTr } from "@/lib/lang-client";
import { buildSchedule, computeTerms, flatRateBps } from "@/lib/loan-calc";
import { LOAN_POLICY, processingFeeBounds } from "@/lib/policy";
import { FREQUENCIES, FREQUENCY_LABELS, PER_INSTALMENT_LABELS, type Frequency } from "@/lib/constants";
import { fmtDate, inr, istDateKey, istDayStart } from "@/lib/money";
import { Field, FormError, UnsavedGuard } from "../FormBits";
import { T } from "../T";

export function LoanApplicationForm({ customerId, basePath }: { customerId: string; basePath: string }) {
  const { busy, error, run } = useAction();
  const trh = useTr();
  const [v, setV] = useState({ frequency: "DAILY" as Frequency, requestedAmount: "", totalToCollect: "", requestedInstalments: "100", termDays: "30", processingFee: "", skipSundays: false });
  // The fee follows 1% of the amount until the collector edits it (allowed: 0.5%–2%).
  const [feeEdited, setFeeEdited] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const givenPaiseNow = Math.round(Number(v.requestedAmount) * 100);
  const feeBounds = givenPaiseNow > 0 ? processingFeeBounds(givenPaiseNow) : null;
  const onAmount = (e: React.ChangeEvent<HTMLInputElement>) => {
    const amount = e.target.value;
    const g = Math.round(Number(amount) * 100);
    const fee = !feeEdited ? (g > 0 ? String(processingFeeBounds(g).defaultPaise / 100) : "") : v.processingFee;
    setV({ ...v, requestedAmount: amount, processingFee: fee });
  };

  // Live preview. Interest = collect − given; per day = collect ÷ days; customer receives given − fee.
  // The server re-validates and recomputes everything.
  const preview = useMemo(() => {
    const givenPaise = Math.round(Number(v.requestedAmount) * 100);
    const collectPaise = Math.round(Number(v.totalToCollect) * 100);
    const feePaise = Math.round(Number(v.processingFee || 0) * 100);
    const bounds = processingFeeBounds(givenPaise);
    const oneTime = v.frequency === "ONE_TIME";
    const days = oneTime ? 1 : Number(v.requestedInstalments); // number of instalments
    const termDays = Number(v.termDays);
    const max = oneTime ? 1 : LOAN_POLICY.tenure[v.frequency].max;
    if (!(givenPaise > 0 && collectPaise > 0 && Number.isInteger(days) && days > 0 && days <= max && feePaise >= 0)) return null;
    if (oneTime && !(Number.isInteger(termDays) && termDays >= 1 && termDays <= LOAN_POLICY.oneTimeDays.max)) return null;
    const interestPaise = collectPaise - givenPaise;
    const problem =
      interestPaise < 0 ? { en: "Amount to collect is less than amount given", hi: "वसूली राशि दी गई राशि से कम है" }
      : collectPaise > givenPaise * 2 ? { en: "Amount to collect cannot be more than 2× the amount given", hi: "वसूली राशि दी गई राशि के 2 गुना से अधिक नहीं हो सकती" }
      : feePaise < bounds.minPaise ? { en: `Processing fee can be reduced only down to ${inr(bounds.minPaise)} (0.5%)`, hi: `प्रोसेसिंग फीस ${inr(bounds.minPaise)} (0.5%) से कम नहीं हो सकती` }
      : feePaise > bounds.maxPaise ? { en: `Processing fee cannot be more than ${inr(bounds.maxPaise)} (2%)`, hi: `प्रोसेसिंग फीस ${inr(bounds.maxPaise)} (2%) से अधिक नहीं हो सकती` }
      : null;
    const terms = { principalPaise: givenPaise, totalInterestPaise: Math.max(0, interestPaise), processingFeePaise: feePaise, instalmentCount: days, frequency: v.frequency, skipSundays: v.frequency === "DAILY" && v.skipSundays, termDays: oneTime ? termDays : null };
    // Indicative start if given today. The actual first collection date is set by admin at disbursement.
    const firstGap = oneTime ? termDays : v.frequency === "WEEKLY" ? 7 : 1;
    const schedule = buildSchedule(terms, istDayStart(istDateKey(new Date(Date.now() + firstGap * 86_400_000))));
    return { ...computeTerms(terms), givenPaise, feePaise, interestPaise, handOverPaise: givenPaise - feePaise, problem, schedule, days };
  }, [v]);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.currentTarget).entries());
        const body = { ...fd, ...v, requestedInstalments: v.frequency === "ONE_TIME" ? "1" : v.requestedInstalments, termDays: v.frequency === "ONE_TIME" ? v.termDays : "", skipSundays: v.frequency === "DAILY" && v.skipSundays, customerId };
        run(() => api<{ id: string }>("/api/loans", { json: body }), { redirect: (r) => `${basePath}/${r.id}` });
      }}
    >
      <UnsavedGuard />
      <fieldset>
        <legend className="label"><T en="How will the customer repay?" hi="ग्राहक पैसा कैसे लौटाएगा?" /></legend>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-zinc-100 p-1" role="radiogroup">
          {FREQUENCIES.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={v.frequency === f}
              onClick={() => setV({ ...v, frequency: f, requestedInstalments: f === "WEEKLY" ? "12" : f === "DAILY" ? "100" : v.requestedInstalments })}
              className={`rounded-lg py-2 text-sm font-semibold transition-all ${v.frequency === f ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-900"}`}>
              <T {...FREQUENCY_LABELS[f]} />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field en="Amount given to customer (₹)" hi="ग्राहक को दी जाने वाली राशि"><input name="requestedAmount" type="number" inputMode="numeric" min={500} step="1" className="input" required value={v.requestedAmount} onChange={onAmount} /></Field>
        <Field en="Amount to collect from customer (₹)" hi="ग्राहक से वसूली जाने वाली कुल राशि"><input name="totalToCollect" type="number" inputMode="numeric" min={500} step="1" className="input" required value={v.totalToCollect} onChange={set("totalToCollect")} /></Field>
        {v.frequency === "DAILY" && <Field en="Number of days" hi="कितने दिन"><input name="requestedInstalments" type="number" inputMode="numeric" min={1} max={LOAN_POLICY.tenure.DAILY.max} step="1" className="input" required value={v.requestedInstalments} onChange={set("requestedInstalments")} /></Field>}
        {v.frequency === "WEEKLY" && <Field en="Number of weeks" hi="कितने हफ्ते"><input name="requestedInstalments" type="number" inputMode="numeric" min={1} max={LOAN_POLICY.tenure.WEEKLY.max} step="1" className="input" required value={v.requestedInstalments} onChange={set("requestedInstalments")} /></Field>}
        {v.frequency === "ONE_TIME" && <Field en="Repay after how many days" hi="कितने दिन बाद पूरा पैसा लौटाएगा"><input name="termDays" type="number" inputMode="numeric" min={1} max={LOAN_POLICY.oneTimeDays.max} step="1" className="input" required value={v.termDays} onChange={set("termDays")} /></Field>}
        <Field
          en="Processing fee (₹)"
          hi="प्रोसेसिंग फीस"
        >
          <input
            name="processingFee" type="number" inputMode="decimal" step="0.01" className="input" required
            min={feeBounds ? feeBounds.minPaise / 100 : 0} max={feeBounds ? feeBounds.maxPaise / 100 : undefined}
            value={v.processingFee}
            onChange={(e) => { setFeeEdited(true); set("processingFee")(e); }}
          />
        </Field>
      </div>
      {v.frequency === "DAILY" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={v.skipSundays} onChange={(e) => setV({ ...v, skipSundays: e.target.checked })} /> <T en="No collection on Sundays" hi="रविवार को वसूली नहीं" /></label>}

      {preview && (
        <div className="space-y-3 rounded-2xl bg-brand-50/60 p-4 text-sm ring-1 ring-brand-600/15 ring-inset">
          {preview.problem ? (
            <p className="font-medium text-red-700"><T {...preview.problem} /></p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-white p-3 shadow-card"><span className="label !mb-0.5"><T en="Interest" hi="ब्याज" /></span><b className="text-base">{inr(preview.interestPaise)}</b> <span className="block text-xs text-zinc-500">({(flatRateBps(preview.givenPaise, preview.interestPaise) / 100).toFixed(2)}%)</span></div>
                <div className="rounded-xl bg-white p-3 shadow-card"><span className="label !mb-0.5"><T {...PER_INSTALMENT_LABELS[v.frequency]} /></span><b className="text-base">{inr(preview.instalmentPaise)}</b>{preview.lastInstalmentPaise !== preview.instalmentPaise && <span className="text-xs text-zinc-500"> (<T en="last" hi="अंतिम" /> {inr(preview.lastInstalmentPaise)})</span>}</div>
                <div className="rounded-xl bg-white p-3 shadow-card"><span className="label !mb-0.5"><T en="Customer receives" hi="ग्राहक को मिलेगा" /></span><b className="text-base text-brand-800">{inr(preview.handOverPaise)}</b></div>
              </div>
              <dl className="space-y-1.5 px-1 text-zinc-600">
                <div className="flex justify-between gap-4"><dt><T en="Interest" hi="ब्याज" /> = {inr(preview.totalPayablePaise)} − {inr(preview.givenPaise)}</dt><dd>{inr(preview.interestPaise)}</dd></div>
                {v.frequency !== "ONE_TIME" && <div className="flex justify-between gap-4"><dt><T {...PER_INSTALMENT_LABELS[v.frequency]} /> = {inr(preview.totalPayablePaise)} ÷ {preview.days} {v.frequency === "WEEKLY" ? <T en="weeks" hi="हफ्ते" /> : <T en="days" hi="दिन" />}</dt><dd>{inr(preview.instalmentPaise)}</dd></div>}
                <div className="flex justify-between gap-4"><dt><T en="Customer receives" hi="ग्राहक को मिलेगा" /> = {inr(preview.givenPaise)} − {inr(preview.feePaise)} <T en="fee" hi="फीस" /></dt><dd>{inr(preview.handOverPaise)}</dd></div>
                {v.frequency === "ONE_TIME"
                  ? <div className="flex justify-between gap-4"><dt><T en="If given today, repay on" hi="आज दिया तो वापसी की तारीख" /></dt><dd>{fmtDate(preview.schedule[0].dueDate)}</dd></div>
                  : <div className="flex justify-between gap-4"><dt><T en="If given today" hi="आज दिया तो" /></dt><dd>{fmtDate(preview.schedule[0].dueDate)} → {fmtDate(preview.schedule[preview.schedule.length - 1].dueDate)}</dd></div>}
              </dl>
            </>
          )}
        </div>
      )}

      <Field en="Purpose of loan" hi="लोन का उद्देश्य"><textarea name="purpose" rows={2} className="input" required maxLength={300} /></Field>
      <p className="text-xs text-zinc-500"><T en="These terms are a proposal. Admin reviews and confirms them before approval; the repayment schedule is created on disbursement." hi="ये शर्तें प्रस्ताव हैं। एडमिन समीक्षा के बाद पुष्टि करेंगे; वितरण पर किस्तों का शेड्यूल बनेगा।" /></p>
      <FormError error={error} />
      <button className="btn-primary" disabled={busy || !!preview?.problem}><T en="Save draft" hi="ड्राफ्ट सहेजें" /></button>
    </form>
  );
}

export function SubmitApplicationButton({ loanId }: { loanId: string }) {
  const { busy, error, success, run } = useAction();
  return (
    <div className="space-y-2">
      <button
        className="btn-primary w-full sm:w-auto"
        disabled={busy}
        onClick={() =>
          run(async () => {
            const r = await api<{ status: string; missing: string[] }>(`/api/loans/${loanId}/submit`, { method: "POST" });
            if (r.status === "KYC_PENDING") throw new Error(`KYC pending — missing: ${r.missing.join(", ")} / KYC अधूरा`);
            return r;
          }, { message: "Submitted for admin review / एडमिन समीक्षा हेतु भेजा गया" })
        }
      >
        <T en="Submit for approval" hi="स्वीकृति हेतु भेजें" />
      </button>
      <FormError error={error} success={success} />
    </div>
  );
}
