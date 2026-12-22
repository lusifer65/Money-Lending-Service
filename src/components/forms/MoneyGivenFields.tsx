"use client";
import { useState } from "react";
import { addDays } from "@/lib/daybook";
import { periodDays } from "@/lib/loan-calc";
import { inr, istDateKey } from "@/lib/money";
import type { Frequency } from "@/lib/constants";
import { Field } from "../FormBits";
import { T } from "../T";

export interface MoneyGivenInitial { givenOn?: string | null; firstDueDate?: string | null; fromCollectionsPaise?: number | null }

/** State shared by the approval and disbursement forms: date given, first collection date, money source. */
export function useMoneyGiven(initial: MoneyGivenInitial, frequency: Frequency, termDays: number | null) {
  const [givenOn, setGivenOn] = useState(initial.givenOn ?? istDateKey());
  const [chosenStart, setStart] = useState<string | null>(initial.firstDueDate ?? null);
  const [reuse, setReuse] = useState((initial.fromCollectionsPaise ?? 0) > 0);
  const [amount, setAmount] = useState(initial.fromCollectionsPaise ? String(initial.fromCollectionsPaise / 100) : "");
  // Until a start date is picked, it follows the date given: next day, next week, or after the agreed days.
  const firstDueDate = chosenStart ?? (givenOn ? addDays(givenOn, periodDays(frequency, termDays)) : "");
  return { givenOn, setGivenOn, firstDueDate, setStart, reuse, setReuse, amount, setAmount, fromCollections: reuse ? amount || "0" : "0" };
}

export function MoneyGivenFields({ m, netPaise, availablePaise, oneTime }: { m: ReturnType<typeof useMoneyGiven>; netPaise: number; availablePaise: number; oneTime: boolean }) {
  const reused = Math.round(Number(m.fromCollections) * 100) || 0;
  const max = Math.min(netPaise, availablePaise);
  const option = (on: boolean, en: string, hi: string) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ring-inset ${m.reuse === on ? "bg-brand-50 ring-brand-600/25" : "bg-white ring-zinc-200"}`}>
      <input type="radio" name="moneySource" className="mt-0.5 h-4 w-4 accent-brand-700" checked={m.reuse === on} onChange={() => m.setReuse(on)} />
      <span><T en={en} hi={hi} /></span>
    </label>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field en="Date money was given" hi="पैसे किस तारीख को दिए" hint="Can be an earlier date / पहले की तारीख भी चुन सकते हैं">
          <input name="disbursedOn" type="date" className="input" value={m.givenOn} max={istDateKey()} onChange={(e) => m.setGivenOn(e.target.value)} required />
        </Field>
        <Field en={oneTime ? "Full repayment due on" : "Collection starts on"} hi={oneTime ? "पूरा पैसा लौटाने की तारीख" : "वसूली किस तारीख से शुरू"}>
          <input name="firstDueDate" type="date" className="input" value={m.firstDueDate} min={m.givenOn ? addDays(m.givenOn, 1) : undefined} onChange={(e) => m.setStart(e.target.value || null)} required />
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="label"><T en="Where did this money come from?" hi="यह पैसा कहाँ से दिया?" /></legend>
        {option(false, "All my own (new) money", "सारा पैसा अलग से (अपना) दिया")}
        {option(true, "Some or all from money collected on other loans", "कुछ या पूरा पैसा चल रहे लोन की वसूली से")}
        {m.reuse && (
          <Field en="Amount taken from collections (₹)" hi="वसूली में से लिया (₹)">
            <input type="number" inputMode="decimal" className="input" min={0} max={max / 100} step="0.01" value={m.amount} onChange={(e) => m.setAmount(e.target.value)} required />
          </Field>
        )}
        <input type="hidden" name="fromCollections" value={m.fromCollections} />
        {m.reuse && (
          <p className="text-xs text-zinc-500">
            <T en="Available from collections" hi="वसूली में उपलब्ध" />: <b>{inr(availablePaise)}</b> · <T en="Your own money" hi="अपना पैसा" />: <b>{inr(Math.max(0, netPaise - reused))}</b>
          </p>
        )}
        {reused > max && <p role="alert" className="text-sm text-red-700"><T en={`Cannot be more than ${inr(max)}`} hi={`${inr(max)} से अधिक नहीं हो सकता`} /></p>}
      </fieldset>
    </div>
  );
}
