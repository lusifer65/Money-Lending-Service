"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { T } from "./T";
import { Icon } from "./Icon";
import type { NavItem } from "./AppShell";

/** The most specific matching item is active (query matches win, then the longest path). */
function useIsActive(items: NavItem[]) {
  const path = usePathname();
  const search = useSearchParams().toString();
  const matches = (i: NavItem) => {
    const [p, q] = i.href.split("?");
    return q ? path === p && search === q : path === p || path.startsWith(p + "/");
  };
  const score = (i: NavItem) => (i.href.includes("?") ? 1000 : 0) + i.href.length;
  const best = items.filter(matches).sort((a, b) => score(b) - score(a))[0];
  return (item: NavItem) => item === best;
}

const MAX_TABS = 5;

/** Splits the menu into always-visible tabs and the "More" list (items marked `more`, else overflow past 5). */
function splitNav(items: NavItem[]) {
  if (items.some((i) => i.more)) return { tabs: items.filter((i) => !i.more), more: items.filter((i) => i.more) };
  if (items.length <= MAX_TABS) return { tabs: items, more: [] as NavItem[] };
  return { tabs: items.slice(0, MAX_TABS - 1), more: items.slice(MAX_TABS - 1) };
}

/** Closes a popup on outside click, Escape and navigation. */
function useDismiss(open: boolean, setOpen: (v: boolean) => void, ref?: React.RefObject<HTMLElement | null>) {
  const pathname = usePathname();
  useEffect(() => { setOpen(false); }, [pathname, setOpen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: MouseEvent) => { if (ref?.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open, setOpen, ref]);
}

export function DesktopNav({ items }: { items: NavItem[] }) {
  const isActive = useIsActive(items);
  const { tabs, more } = splitNav(items);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(open, setOpen, ref);
  const activeMore = more.find(isActive);
  const pill = (active: boolean) => `flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${active ? "bg-brand-50 text-brand-800" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"}`;
  return (
    <nav className="-mx-1 hidden gap-1 pb-2.5 md:flex" aria-label="Main">
      {tabs.map((n) => {
        const active = isActive(n);
        return (
          <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={pill(active)}>
            {n.icon && <Icon name={n.icon} className={`h-4 w-4 ${active ? "text-brand-700" : "text-zinc-400"}`} />}
            <T en={n.en} hi={n.hi} />
          </Link>
        );
      })}
      {more.length > 0 && (
        <div ref={ref} className="relative">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="true" className={pill(!!activeMore || open)}>
            <Icon name="grid" className={`h-4 w-4 ${activeMore ? "text-brand-700" : "text-zinc-400"}`} />
            {activeMore ? <T en={activeMore.en} hi={activeMore.hi} /> : <T en="More" hi="और" />}
            <Icon name="chevronDown" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          {open && (
            <ul className="pop-in absolute left-0 top-full z-30 mt-1.5 w-60 overflow-hidden rounded-2xl bg-white p-1.5 shadow-pop ring-1 ring-zinc-900/[0.08]">
              {more.map((n) => {
                const active = isActive(n);
                return (
                  <li key={n.href}>
                    <Link href={n.href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${active ? "bg-brand-50 text-brand-800" : "text-zinc-700 hover:bg-zinc-50"}`}>
                      <Icon name={n.icon ?? "grid"} className={`h-4.5 w-4.5 ${active ? "text-brand-700" : "text-zinc-400"}`} />
                      <T en={n.en} hi={n.hi} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </nav>
  );
}

/**
 * Bottom tab bar with icons. Sections marked `more` (or past the fifth) go into a "More" sheet,
 * so every section stays reachable on a phone.
 */
export function MobileNav({ items }: { items: NavItem[] }) {
  const isActive = useIsActive(items);
  const [open, setOpen] = useState(false);
  useDismiss(open, setOpen);

  const { tabs, more } = splitNav(items);
  const overflow = more.length > 0;
  const moreActive = more.some(isActive);
  const cols = tabs.length + (overflow ? 1 : 0);

  const tab = (active: boolean, icon: NavItem["icon"], label: React.ReactNode) => (
    <span className="flex flex-col items-center gap-1">
      <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-brand-100 text-brand-800" : "text-zinc-500"}`}>
        {icon && <Icon name={icon} className="h-5 w-5" strokeWidth={active ? 2.1 : 1.8} />}
      </span>
      <span className={`max-w-full truncate text-[11px] leading-none ${active ? "font-semibold text-brand-800" : "text-zinc-500"}`}>{label}</span>
    </span>
  );

  return (
    <>
      {open && (
        <div className="no-print fixed inset-0 z-30 md:hidden" role="dialog" aria-modal="true" aria-label="More / और">
          <button type="button" aria-label="Close / बंद करें" className="fade-in absolute inset-0 bg-zinc-950/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div className="sheet-in absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-pop">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-zinc-200" aria-hidden />
            <ul className="grid grid-cols-3 gap-2">
              {more.map((n) => {
                const active = isActive(n);
                return (
                  <li key={n.href}>
                    <Link href={n.href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}
                      className={`flex min-h-22 flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-center text-xs font-medium transition-colors ${active ? "bg-brand-50 text-brand-800 ring-1 ring-brand-600/20" : "bg-zinc-50 text-zinc-700 active:bg-zinc-100"}`}>
                      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${active ? "bg-brand-100 text-brand-700" : "bg-white text-zinc-600 shadow-card ring-1 ring-zinc-900/5"}`}>
                        <Icon name={n.icon ?? "grid"} className="h-5 w-5" />
                      </span>
                      <T en={n.en} hi={n.hi} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
      <nav className="no-print fixed inset-x-0 bottom-0 z-20 grid border-t border-zinc-200/80 bg-white/95 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} aria-label="Mobile">
        {tabs.map((n) => {
          const active = isActive(n);
          return (
            <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className="min-w-0 px-1">
              {tab(active, n.icon, <T en={n.en} hi={n.hi} />)}
            </Link>
          );
        })}
        {overflow && (
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" className="min-w-0 px-1">
            {tab(moreActive || open, "grid", <T en="More" hi="और" />)}
          </button>
        )}
      </nav>
    </>
  );
}
