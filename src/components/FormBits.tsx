"use client";
import { useEffect, useRef } from "react";
import { useLang } from "@/lib/lang-client";
import { pickLang } from "@/lib/i18n";
import { T } from "./T";
import { Icon } from "./Icon";

/**
 * Put inside a long <form>: once something is typed, the browser warns before a reload, tab close or
 * leaving the site, so half-filled details are not lost by accident. (In-app navigation after a
 * successful save does not trigger it.)
 */
export function UnsavedGuard() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    let dirty = false;
    const mark = () => { dirty = true; };
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    form.addEventListener("input", mark);
    form.addEventListener("change", mark);
    window.addEventListener("beforeunload", warn);
    return () => { form.removeEventListener("input", mark); form.removeEventListener("change", mark); window.removeEventListener("beforeunload", warn); };
  }, []);
  return <span ref={ref} hidden />;
}

/** Red asterisk for required fields. */
export function Req() {
  return <span className="ml-0.5 text-red-600" aria-hidden>*</span>;
}

export function Field({ en, hi, hint, req, children }: { en: string; hi: string; hint?: string; req?: boolean; children: React.ReactNode }) {
  const lang = useLang();
  return (
    <label className="block">
      <span className="label"><T en={en} hi={hi} />{req && <Req />}</span>
      {children}
      {hint && <span className="hint block">{pickLang(hint, lang)}</span>}
    </label>
  );
}

/** Shows an error / success message in the active language (server messages are "English / हिंदी"). */
export function FormError({ error, success }: { error?: string | null; success?: string | null }) {
  const lang = useLang();
  if (error) return <div role="alert" className="fade-in flex gap-2.5 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800 ring-1 ring-red-600/15 ring-inset"><Icon name="alert" className="mt-px h-4.5 w-4.5 shrink-0 text-red-600" /><span className="min-w-0 whitespace-pre-line break-words">{pickLang(error, lang)}</span></div>;
  if (success) return <div role="status" className="fade-in flex gap-2.5 rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm text-brand-900 ring-1 ring-brand-600/20 ring-inset"><Icon name="checkCircle" className="mt-px h-4.5 w-4.5 text-brand-600" />{pickLang(success, lang)}</div>;
  return null;
}
