import Link from "next/link";
import type { RunningLoan } from "@/lib/services/collections";
import { inr } from "@/lib/money";
import { Empty } from "./ui";
import { TodayActions } from "./forms/TodayActions";
import { Avatar, Icon } from "./Icon";
import { T } from "./T";
import { TrInput } from "./TrInput";

const FILTERS = [
  { k: "", en: "All", hi: "सभी" },
  { k: "todo", en: "Not updated", hi: "अपडेट बाकी" },
  { k: "received", en: "Received", hi: "मिला" },
  { k: "not", en: "Not received", hi: "नहीं मिला" },
] as const;

function bucket(l: RunningLoan): "received" | "not" | "todo" | "none" {
  if (l.today.receivedPaise > 0) return "received";
  if (l.today.state === "NOT_RECEIVED") return "not";
  if (l.today.expectedPaise > 0) return "todo";
  return "none";
}

/** Running loans: who, how much paid, how much left, and today's Received / Not received. */
export function RunningLoans({ loans, filter, q, base }: { loans: RunningLoan[]; filter?: string; q?: string; base: "/admin" | "/collector" }) {
  let expected = 0, received = 0;
  for (const l of loans) { expected += l.today.expectedPaise; received += l.today.receivedPaise; }
  const f = FILTERS.some((x) => x.k === filter) ? filter ?? "" : "";
  const needle = q?.trim().toLowerCase() ?? "";
  const shown = loans.filter((l) =>
    (!f || bucket(l) === f) &&
    (!needle || l.customer.name.toLowerCase().includes(needle) || l.loanNo.toLowerCase().includes(needle)));
  const href = (k: string) => {
    const p = new URLSearchParams();
    if (k) p.set("today", k);
    if (needle) p.set("q", q!.trim());
    const s = p.toString();
    return `${base}/loans${s ? `?${s}` : ""}`;
  };

  return (
    <>
      {/* Today in one line */}
      <div className="card mb-4 grid grid-cols-3 divide-x divide-zinc-100 !p-0 text-center">
        <Total en="To collect today" hi="आज लेना है" value={inr(expected)} />
        <Total en="Received" hi="मिला" value={inr(received)} tone="text-brand-700" />
        <Total en="Left" hi="बाकी" value={inr(Math.max(0, expected - received))} tone={expected > received ? "text-amber-700" : undefined} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex flex-1 flex-wrap gap-1.5">
          {FILTERS.map((x) => (
            <Link key={x.k} href={href(x.k)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ${f === x.k ? "bg-brand-700 text-white ring-brand-700" : "bg-white text-zinc-600 ring-zinc-200"}`}>
              <T en={x.en} hi={x.hi} />
            </Link>
          ))}
        </div>
        <form action={`${base}/loans`} className="relative w-full sm:w-52">
          {f && <input type="hidden" name="today" value={f} />}
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <TrInput name="q" defaultValue={q ?? ""} placeholderEn="Search name" placeholderHi="नाम खोजें" aria-label="Search" className="input !min-h-9 !py-1.5 !pl-9 text-sm" />
        </form>
      </div>

      <div className="card !px-0 !py-0 overflow-hidden">
        {shown.length === 0 ? <div className="p-4"><Empty icon="banknote" en="No running loans here" hi="यहाँ कोई चालू लोन नहीं" /></div> : (
          <ul className="divide-y divide-zinc-100">
            {shown.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:px-5">
                <Link href={`${base}/loans/${l.id}`} className="flex min-w-0 flex-1 basis-56 items-center gap-3">
                  <Avatar name={l.customer.name} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{l.customer.name}</div>
                    <div className="text-xs text-zinc-500">
                      <T en="Paid" hi="जमा" /> <b className="text-brand-700">{inr(l.paidPaise)}</b> · <T en="Left" hi="बाकी" /> <b className="text-zinc-800">{inr(l.outstandingPaise)}</b>
                      {l.overduePaise > 0 && <span className="ml-1 font-semibold text-red-600">· <T en="Late" hi="देरी" /></span>}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[11px] text-zinc-500"><T en="Today" hi="आज" /></div>
                    <div className="font-bold tabular-nums">{inr(l.today.expectedPaise)}</div>
                  </div>
                  <TodayActions
                    loanId={l.id}
                    loanLabel={l.customer.name}
                    state={l.today.state}
                    expectedPaise={l.today.expectedPaise}
                    receivedPaise={l.today.receivedPaise}
                    outstandingPaise={l.outstandingPaise}
                    instalmentPaise={l.instalmentPaise}
                    collectHref={`${base}/collect/${l.id}`}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

function Total({ en, hi, value, tone = "text-zinc-900" }: { en: string; hi: string; value: string; tone?: string }) {
  return (
    <div className="px-2 py-3">
      <div className="text-[11px] font-medium text-zinc-500"><T en={en} hi={hi} /></div>
      <div className={`mt-0.5 text-base font-bold tabular-nums sm:text-lg ${tone}`}>{value}</div>
    </div>
  );
}
