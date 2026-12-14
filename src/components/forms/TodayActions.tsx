"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, useAction } from "@/lib/client";
import { inr, istDateKey } from "@/lib/money";
import { MISSED_REASONS, MISSED_REASON_LABELS, type MissedReason } from "@/lib/constants";
import type { DayState } from "@/lib/daybook";
import { tr } from "@/lib/lang-client";
import { FormError } from "../FormBits";
import { Icon } from "../Icon";
import { T } from "../T";

type Mode = "received" | "missed" | null;

/**
 * Two buttons for a day: "Received" (enter cash amount, save) and "Not received" (tap a reason).
 * UPI / bank payments open the full collection form, which asks for the reference and account.
 */
export function TodayActions({ loanId, loanLabel, state, expectedPaise, receivedPaise, outstandingPaise, instalmentPaise, collectHref, day, compact = false }: {
  loanId: string; loanLabel: string; state: DayState; expectedPaise: number; receivedPaise: number;
  outstandingPaise: number; instalmentPaise: number | null; collectHref: string;
  /** YYYY-MM-DD of an earlier day (admin only); omitted = today. */
  day?: string;
  /** Buttons only (the day-by-day table shows the status itself). */
  compact?: boolean;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const undo = useAction();
  const got = receivedPaise > 0;
  const past = !!day && day !== istDateKey();
  const dateLabel = past ? new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "";
  const undoUrl = `/api/loans/${loanId}/not-received${past ? `?day=${day}` : ""}`;

  if (!got && state !== "NOT_RECEIVED" && expectedPaise === 0) {
    return <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700"><Icon name="checkCircle" className="h-4 w-4" /><T en="Nothing due" hi="कुछ देय नहीं" /></span>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {compact ? null : got ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800 ring-1 ring-inset ring-brand-600/20">
          <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.4} />{inr(receivedPaise)} <T en="received" hi="मिला" />
        </span>
      ) : state === "NOT_RECEIVED" ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
          <Icon name="x" className="h-3.5 w-3.5" strokeWidth={2.4} /><T en="Not received" hi="नहीं मिला" />
        </span>
      ) : null}

      {!got && (
        <button type="button" onClick={() => setMode("received")} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-700 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-800">
          <Icon name="check" className="h-3.5 w-3.5" strokeWidth={2.4} /><T en="Received" hi="मिला" />
        </button>
      )}
      {!got && state !== "NOT_RECEIVED" && (
        <button type="button" onClick={() => setMode("missed")} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-zinc-700 ring-1 ring-inset ring-zinc-300 transition-colors hover:bg-zinc-50">
          <Icon name="x" className="h-3.5 w-3.5" strokeWidth={2.4} /><T en="Not received" hi="नहीं मिला" />
        </button>
      )}
      {!got && state === "NOT_RECEIVED" && (
        <button type="button" disabled={undo.busy} onClick={() => undo.run(() => api(undoUrl, { method: "DELETE" }))} className="text-xs font-semibold text-zinc-500 underline-offset-2 hover:underline">
          <T en="Undo" hi="वापस लें" />
        </button>
      )}
      {undo.error && <span className="text-xs text-red-600">{undo.error}</span>}

      <QuickDialog open={mode !== null} onClose={() => setMode(null)} title={past
          ? (mode === "missed" ? tr(`Money not received on ${dateLabel}`, `${dateLabel} को पैसे नहीं मिले`) : tr(`Money received on ${dateLabel}`, `${dateLabel} को पैसे मिले`))
          : (mode === "missed" ? tr("Money not received today", "आज पैसे नहीं मिले") : tr("Money received today", "आज पैसे मिले"))} sub={loanLabel}>
        {mode === "received" && (
          <ReceivedForm loanId={loanId} day={day ?? istDateKey()} past={past} expectedPaise={expectedPaise} instalmentPaise={instalmentPaise} outstandingPaise={outstandingPaise} collectHref={collectHref} onDone={() => setMode(null)} />
        )}
        {mode === "missed" && <MissedForm loanId={loanId} day={past ? day : undefined} onDone={() => setMode(null)} />}
      </QuickDialog>
    </div>
  );
}

export function QuickDialog({ open, onClose, title, sub, children }: { open: boolean; onClose: () => void; title: string; sub: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-0 mt-auto w-full max-w-none rounded-t-3xl bg-white p-0 text-left text-zinc-900 backdrop:bg-zinc-950/45 sm:m-auto sm:max-w-md sm:rounded-3xl sm:shadow-pop"
    >
      {open && (
        <div className="sheet-in p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{title}</h2>
              <p className="text-sm text-zinc-500">{sub}</p>
            </div>
            <button type="button" onClick={onClose} aria-label={tr("Close", "बंद करें")} className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100"><Icon name="x" className="h-5 w-5" /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

function ReceivedForm({ loanId, day, past, expectedPaise, instalmentPaise, outstandingPaise, collectHref, onDone }: {
  loanId: string; day: string; past: boolean; expectedPaise: number; instalmentPaise: number | null; outstandingPaise: number; collectHref: string; onDone: () => void;
}) {
  const { busy, error, run } = useAction();
  const start = Math.min(expectedPaise > 0 ? expectedPaise : instalmentPaise ?? 0, outstandingPaise);
  const [amount, setAmount] = useState((start / 100).toFixed(2));
  const [key] = useState(() => crypto.randomUUID()); // one key per dialog: double taps can't create two payments
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("loanId", loanId);
        fd.set("amount", amount);
        fd.set("paidOn", day);
        fd.set("method", "CASH");
        fd.set("idempotencyKey", key);
        run(() => api("/api/payments", { form: fd })).then((r) => { if (r) onDone(); });
      }}
    >
      <label className="block">
        <span className="label"><T en="Amount (cash)" hi="राशि (नकद)" /></span>
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-xl font-semibold text-zinc-400">₹</span>
          <input type="number" inputMode="decimal" step="0.01" min={1} max={outstandingPaise / 100} value={amount} onChange={(e) => setAmount(e.target.value)} className="input !min-h-14 !pl-10 text-2xl font-bold tabular-nums" required autoFocus />
        </div>
      </label>
      <FormError error={error} />
      <button type="submit" disabled={busy} className="btn-primary w-full !min-h-12">
        <Icon name="check" className="h-4 w-4" strokeWidth={2.4} />{busy ? <T en="Saving…" hi="सेव हो रहा है…" /> : <T en="Save" hi="सेव करें" />}
      </button>
      <Link href={collectHref} className="block text-center text-sm font-semibold text-brand-700 hover:underline">
        <T en="Paid by UPI / bank?" hi="UPI / बैंक से मिला?" />
      </Link>
    </form>
  );
}

function MissedForm({ loanId, day, onDone }: { loanId: string; day?: string; onDone: () => void }) {
  const { busy, error, run } = useAction();
  const save = (reason: MissedReason) =>
    run(() => api(`/api/loans/${loanId}/not-received`, { json: { reason, day } })).then((r) => { if (r) onDone(); });
  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-600"><T en="Why? Tap one:" hi="क्यों? एक चुनें:" /></p>
      <div className="grid gap-2">
        {MISSED_REASONS.map((r) => (
          <button key={r} type="button" disabled={busy} onClick={() => save(r)} className="min-h-12 rounded-xl bg-white px-4 text-left text-sm font-semibold text-zinc-800 ring-1 ring-inset ring-zinc-300 hover:bg-zinc-50 disabled:opacity-60">
            <T en={MISSED_REASON_LABELS[r].en} hi={MISSED_REASON_LABELS[r].hi} />
          </button>
        ))}
      </div>
      <FormError error={error} />
    </div>
  );
}
