"use client";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/client";
import { setLang, useLang } from "@/lib/lang-client";
import { T } from "./T";
import { Avatar, Icon } from "./Icon";

/**
 * Header account menu: who is signed in, language preference (saved in localStorage) and logout.
 * Keeps the header uncluttered while the language switch stays one tap away.
 */
export function AccountMenu({ name, role }: { name: string; role: { en: string; hi: string } }) {
  const [open, setOpen] = useState(false);
  const lang = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        className="flex min-h-10 items-center gap-2 rounded-full py-1 pr-2 pl-1 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100"
      >
        <Avatar name={name} size="sm" />
        <span className="hidden max-w-40 truncate sm:inline">{name}</span>
        <svg aria-hidden viewBox="0 0 20 20" className={`h-4 w-4 text-zinc-400 transition-transform ${open ? "rotate-180" : ""}`}><path fill="currentColor" d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" /></svg>
      </button>

      {open && (
        <div id={menuId} className="pop-in absolute right-0 top-full z-30 mt-2 w-64 overflow-hidden rounded-2xl bg-white shadow-pop ring-1 ring-zinc-900/[0.08]">
          <div className="flex items-center gap-3 px-4 pt-4 pb-3">
            <Avatar name={name} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-zinc-900">{name}</div>
              <div className="text-xs text-zinc-500"><T {...role} /></div>
            </div>
          </div>
          <div className="border-t border-zinc-100 px-4 py-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-zinc-500"><Icon name="globe" className="h-3.5 w-3.5" /><T en="Language" hi="भाषा" /></div>
            <div role="radiogroup" aria-label="Language / भाषा" className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-100 p-1 text-sm">
              {([["en", "English"], ["hi", "हिंदी"]] as const).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={lang === code}
                  lang={code}
                  onClick={() => setLang(code)}
                  className={`rounded-lg py-1.5 font-medium transition-colors ${lang === code ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-900"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="border-t border-zinc-100 p-1.5">
            <button
              type="button"
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-red-700 hover:bg-red-50"
              onClick={async () => {
                await api("/api/auth/logout", { method: "POST" }).catch(() => {});
                window.location.replace("/login?reason=logged_out");
              }}
            >
              <Icon name="logout" className="h-4 w-4" /><T en="Logout" hi="लॉगआउट" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
