import type { DayRow, DayState } from "@/lib/daybook";
import { MISSED_REASON_LABELS, type MissedReason } from "@/lib/constants";
import { inr } from "@/lib/money";
import { Badge, TableWrap } from "./ui";
import { T } from "./T";
import { TodayActions } from "./forms/TodayActions";

/** Loan details needed to update a day from the table (admin only). */
export interface DayActionsCtx { loanId: string; loanLabel: string; outstandingPaise: number; instalmentPaise: number | null; collectHref: string }

export const DAY_STATE: Record<DayState, { en: string; hi: string; tone: string }> = {
  RECEIVED: { en: "Paid", hi: "जमा", tone: "green" },
  PARTIAL: { en: "Part paid", hi: "थोड़ा जमा", tone: "amber" },
  NOT_RECEIVED: { en: "Not received", hi: "नहीं मिला", tone: "red" },
  NO_PAYMENT: { en: "Not paid", hi: "जमा नहीं", tone: "red" },
  PENDING: { en: "Not updated", hi: "अपडेट बाकी", tone: "blue" },
  ADVANCE: { en: "Paid earlier", hi: "पहले जमा", tone: "teal" },
  NO_DUE: { en: "No instalment", hi: "किस्त नहीं", tone: "gray" },
};

const fullDay = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const asUtc = (key: string) => new Date(`${key}T00:00:00Z`);

function DayTable({ rows, actions }: { rows: DayRow[]; actions?: DayActionsCtx }) {
  return (
    <TableWrap>
      <thead><tr><th><T en="Date" hi="तारीख" /></th><th><T en="Paid" hi="जमा" /></th><th><T en="Left" hi="बाकी" /></th><th><T en="Status" hi="स्थिति" /></th>{actions && <th><T en="Update" hi="अपडेट" /></th>}</tr></thead>
      <tbody>
        {rows.map((r) => {
          const s = DAY_STATE[r.state];
          const reason = r.missed ? MISSED_REASON_LABELS[r.missed.reason as MissedReason] : null;
          return (
            <tr key={r.key}>
              <td className="whitespace-nowrap">{fullDay.format(asUtc(r.key))}</td>
              <td className={`tabular-nums font-semibold ${r.receivedPaise ? "text-brand-700" : "text-zinc-400"}`}>{r.receivedPaise ? inr(r.receivedPaise) : "—"}</td>
              <td className="tabular-nums">{inr(r.balancePaise)}</td>
              <td>
                <Badge tone={s.tone}><T en={s.en} hi={s.hi} /></Badge>
                {reason && <div className="mt-0.5 text-xs text-zinc-500"><T en={reason.en} hi={reason.hi} /></div>}
              </td>
              {actions && (
                <td>
                  {r.receivedPaise === 0 && (r.expectedPaise > 0 || r.missed) && (
                    <TodayActions {...actions} compact day={r.key} state={r.state} expectedPaise={r.expectedPaise} receivedPaise={0} />
                  )}
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </TableWrap>
  );
}

/** Day-by-day: date, paid, left, status. Newest first; latest two weeks open, older days folded. */
export function DayBookTable({ days, actions }: { days: DayRow[]; actions?: DayActionsCtx }) {
  const rows = [...days].reverse().filter((d) => d.state !== "NO_DUE"); // skip days off (e.g. Sundays)
  const recent = rows.slice(0, 14);
  const older = rows.slice(14);
  return (
    <>
      <DayTable rows={recent} actions={actions} />
      {older.length > 0 && (
        <details className="mt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-brand-700 [&::-webkit-details-marker]:hidden"><T en={`Show ${older.length} earlier days`} hi={`पिछले ${older.length} दिन देखें`} /></summary>
          <DayTable rows={older} actions={actions} />
        </details>
      )}
    </>
  );
}
