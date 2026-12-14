import Link from "next/link";
import { PAYMENT_STATUS_LABELS, STATUS_LABELS, type LoanStatus } from "@/lib/constants";
import { Icon, type IconName } from "./Icon";
import { T } from "./T";

// Soft tinted pills: colour carries meaning (paid, due, overdue), text stays readable.
const PILL: Record<string, string> = {
  gray: "bg-zinc-100 text-zinc-600 ring-zinc-500/15",
  slate: "bg-slate-100 text-slate-700 ring-slate-500/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  blue: "bg-sky-50 text-sky-800 ring-sky-600/20",
  teal: "bg-teal-50 text-teal-800 ring-teal-600/20",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  green: "bg-brand-50 text-brand-800 ring-brand-600/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
};
const DOT: Record<string, string> = {
  gray: "bg-zinc-400", slate: "bg-slate-500", amber: "bg-amber-500", blue: "bg-sky-500",
  teal: "bg-teal-500", indigo: "bg-indigo-500", green: "bg-brand-500", red: "bg-red-500",
};

export function Badge({ tone = "gray", children }: { tone?: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 align-middle text-[11px] font-semibold ring-1 ring-inset ${PILL[tone] ?? PILL.gray}`}>
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOT[tone] ?? DOT.gray}`} />
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS_LABELS[status as LoanStatus] ?? { en: status, hi: "", tone: "gray" };
  return <Badge tone={s.tone}><T en={s.en} hi={s.hi} /></Badge>;
}

export function PaymentStatusBadge({ status }: { status: string }) {
  const s = PAYMENT_STATUS_LABELS[status] ?? { en: status, hi: "", tone: "gray" };
  return <Badge tone={s.tone}><T en={s.en} hi={s.hi} /></Badge>;
}

/** Label in the active language. */
export function Bi({ en, hi, className = "" }: { en: string; hi: string; className?: string }) {
  return <span className={className}><T en={en} hi={hi} /></span>;
}

export function PageTitle({ en, hi, action, sub, back }: { en: string; hi: string; action?: React.ReactNode; sub?: React.ReactNode; back?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="min-w-0">
        {back && (
          <Link href={back} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-zinc-500 hover:text-zinc-900">
            <Icon name="arrowLeft" className="h-4 w-4" /><T en="Back" hi="वापस" />
          </Link>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-[1.75rem]"><T en={en} hi={hi} /></h1>
        {sub && <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-500">{sub}</div>}
      </div>
      {action}
    </div>
  );
}

const TONE = {
  default: { value: "text-zinc-900", icon: "bg-zinc-100 text-zinc-600" },
  good: { value: "text-zinc-900", icon: "bg-brand-50 text-brand-700" },
  bad: { value: "text-red-700", icon: "bg-red-50 text-red-600" },
  warn: { value: "text-zinc-900", icon: "bg-amber-50 text-amber-700" },
};

export function Stat({ en, hi, value, tone = "default", href, icon, sub }: {
  en: string; hi: string; value: React.ReactNode; tone?: keyof typeof TONE; href?: string; icon?: IconName; sub?: React.ReactNode;
}) {
  const t = TONE[tone];
  const body = (
    <div className={`card flex h-full flex-col gap-3 !p-4 ${href ? "transition-shadow group-hover:shadow-md group-hover:ring-brand-600/25" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-500"><T en={en} hi={hi} /></span>
        {icon && <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${t.icon}`}><Icon name={icon} className="h-4 w-4" /></span>}
      </div>
      <div className={`text-lg font-bold tabular-nums tracking-tight sm:text-xl ${t.value}`}>{value}</div>
      {sub && <div className="-mt-2 text-xs text-zinc-500">{sub}</div>}
    </div>
  );
  return href ? <Link href={href} className="group block rounded-2xl">{body}</Link> : body;
}

/** A titled white card. `flush` removes body padding (for lists that run edge to edge). */
export function Section({ en, hi, children, action, flush }: { en: string; hi: string; children: React.ReactNode; action?: React.ReactNode; flush?: boolean }) {
  return (
    <section className="mb-6 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-zinc-900/[0.06]">
      <div className="flex min-h-12 items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2.5 sm:px-5">
        <h2 className="text-[15px] font-semibold text-zinc-900"><T en={en} hi={hi} /></h2>
        {action}
      </div>
      <div className={flush ? "" : "px-4 py-3 sm:px-5 sm:py-4"}>{children}</div>
    </section>
  );
}

export function Empty({ en, hi, icon = "inbox" }: { en: string; hi: string; icon?: IconName }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-400"><Icon name={icon} className="h-6 w-6" /></span>
      <p className="text-sm text-zinc-500"><T en={en} hi={hi} /></p>
    </div>
  );
}

export function Row({ k, v }: { k: React.ReactNode; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-6 border-b border-zinc-100 py-2.5 text-sm last:border-b-0">
      <dt className="text-zinc-500">{k}</dt>
      <dd className="text-right tabular-nums text-zinc-900">{v}</dd>
    </div>
  );
}

const NOTICE = {
  info: { box: "bg-sky-50 text-sky-900 ring-sky-600/15", icon: "info" as const, ic: "text-sky-600" },
  warn: { box: "bg-amber-50 text-amber-900 ring-amber-600/20", icon: "alert" as const, ic: "text-amber-600" },
  error: { box: "bg-red-50 text-red-900 ring-red-600/15", icon: "alert" as const, ic: "text-red-600" },
  success: { box: "bg-brand-50 text-brand-900 ring-brand-600/20", icon: "checkCircle" as const, ic: "text-brand-600" },
};

export function Notice({ tone = "info", children }: { tone?: keyof typeof NOTICE; children: React.ReactNode }) {
  const n = NOTICE[tone];
  return (
    <div className={`mb-6 flex gap-3 rounded-xl px-4 py-3 text-sm ring-1 ring-inset ${n.box}`} role={tone === "error" ? "alert" : "status"}>
      <Icon name={n.icon} className={`mt-px h-5 w-5 ${n.ic}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5"><table className="table">{children}</table></div>;
}

/** Scrollable pill filters. */
export function Tabs({ items }: { items: { href: string; active: boolean; label: React.ReactNode }[] }) {
  return (
    <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {items.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined}
          className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${t.active ? "bg-zinc-900 text-white shadow-sm" : "bg-white text-zinc-600 ring-1 ring-zinc-200 ring-inset hover:text-zinc-900 hover:ring-zinc-300"}`}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}

/** Paid vs total progress bar. */
export function Progress({ value, max, tone = "brand" }: { value: number; max: number; tone?: "brand" | "red" | "white" }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const track = tone === "white" ? "bg-white/20" : "bg-zinc-100";
  const bar = { brand: "bg-brand-500", red: "bg-red-500", white: "bg-white" }[tone];
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full ${track}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <div className={`h-full rounded-full ${bar} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}
