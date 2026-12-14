"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { tr } from "@/lib/lang-client";
import { CustomerForm } from "./forms/CustomerForm";
import { T } from "./T";
import { Icon } from "./Icon";

/**
 * "New customer" trigger + modal (native <dialog>: focus trap, Esc, inert background).
 * Mobile: full-screen sheet with a floating "+" button above the bottom nav.
 * Desktop: centred dialog opened from the page header button.
 */
export function NewCustomerModal({ basePath, defaultOpen = false }: { basePath: string; defaultOpen?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const show = useCallback(() => setOpen(true), []);

  // Opened via ?new=1 (e.g. old links to /customers/new).
  useEffect(() => { if (defaultOpen) setOpen(true); }, [defaultOpen]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden"; // keep the page behind from scrolling
    return () => { html.style.overflow = prev; };
  }, [open]);

  const isDirty = () =>
    [...(ref.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select") ?? [])]
      .some((el) => (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio") ? el.checked : el.value.trim() !== ""));

  const close = () => {
    if (isDirty() && !confirm(tr("Discard the details entered?", "भरी गई जानकारी हटा दें?"))) return;
    setOpen(false);
    if (defaultOpen) router.replace(pathname); // drop ?new=1
  };

  return (
    <>
      <button type="button" onClick={show} className="btn-primary hidden sm:inline-flex">
        <Icon name="plus" className="h-4 w-4" /><T en="New customer" hi="नया ग्राहक" />
      </button>
      {/* Mobile: thumb-reachable floating action button, above the bottom navigation */}
      <button
        type="button"
        onClick={show}
        className="no-print fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 flex h-14 items-center gap-2 rounded-2xl bg-brand-700 px-5 text-sm font-semibold text-white shadow-lg shadow-brand-900/30 transition-transform active:scale-95 sm:hidden"
      >
        <Icon name="plus" className="h-5 w-5" strokeWidth={2.2} />
        <T en="New customer" hi="नया ग्राहक" />
      </button>

      <dialog
        ref={ref}
        aria-labelledby="new-customer-title"
        onCancel={(e) => { e.preventDefault(); close(); }}
        onClick={(e) => { if (e.target === ref.current) close(); }}
        className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-white p-0 text-zinc-900 backdrop:bg-zinc-950/45 backdrop:backdrop-blur-[2px] sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-3xl sm:shadow-pop"
      >
        {open && (
          <div className="sheet-in flex h-full max-h-dvh flex-col sm:max-h-[90dvh]">
            <header className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <h2 id="new-customer-title" className="text-base font-semibold tracking-tight"><T en="New customer" hi="नया ग्राहक" /></h2>
                <p className="truncate text-xs text-zinc-500"><T en="Collect only what is needed, with the customer's consent." hi="केवल आवश्यक जानकारी, ग्राहक की सहमति से।" /></p>
              </div>
              <button type="button" onClick={close} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900" aria-label={tr("Close", "बंद करें")}>
                <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5"><path fill="currentColor" d="M5.7 4.3a1 1 0 0 0-1.4 1.4L8.6 10l-4.3 4.3a1 1 0 1 0 1.4 1.4l4.3-4.3 4.3 4.3a1 1 0 0 0 1.4-1.4L11.4 10l4.3-4.3a1 1 0 0 0-1.4-1.4L10 8.6 5.7 4.3Z" /></svg>
              </button>
            </header>
            <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-5 sm:px-6">
              <CustomerForm basePath={basePath} onCancel={close} />
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
