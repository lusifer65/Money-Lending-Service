"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { T } from "./T";
import { Icon } from "./Icon";

type Req = { id: string; en: string; hi: string; message: string | null };

/**
 * Customer: shown once per login session when staff have asked for uploads.
 * A request already seen this session doesn't open it again; a new request does.
 */
export function RequestsPopup({ requests }: { requests: Req[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const ids = requests.map((r) => r.id).join(",");
  const KEY = "upload-requests-seen";
  useEffect(() => {
    const seen = new Set((sessionStorage.getItem(KEY) ?? "").split(","));
    if (ids && ids.split(",").some((id) => !seen.has(id))) setOpen(true);
  }, [ids]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => {
    const seen = new Set((sessionStorage.getItem(KEY) ?? "").split(",").filter(Boolean));
    for (const r of requests) seen.add(r.id);
    sessionStorage.setItem(KEY, [...seen].join(","));
    setOpen(false);
  };
  if (requests.length === 0) return null;
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === ref.current) close(); }}
      aria-labelledby="req-popup-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-white p-0 text-zinc-900 shadow-pop backdrop:bg-zinc-950/45">
      {open && (
        <div className="p-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><Icon name="upload" /></span>
            <h2 id="req-popup-title" className="text-lg font-semibold"><T en="Please upload" hi="कृपया अपलोड करें" /></h2>
          </div>
          <p className="mb-3 text-sm text-zinc-600"><T en="Our staff have asked you to upload:" hi="हमारे स्टाफ ने अपलोड करने को कहा है:" /></p>
          <ul className="mb-4 divide-y divide-zinc-100 rounded-2xl ring-1 ring-zinc-200">
            {requests.map((r) => (
              <li key={r.id}>
                <Link href={`/customer/requests/${r.id}`} onClick={close} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium"><T en={r.en} hi={r.hi} /></div>
                    {r.message && <div className="truncate text-xs text-zinc-500">{r.message}</div>}
                  </div>
                  <span className="text-sm font-semibold text-brand-700"><T en="Upload" hi="अपलोड" /></span>
                </Link>
              </li>
            ))}
          </ul>
          <button type="button" onClick={close} className="btn-secondary w-full"><T en="Later" hi="बाद में" /></button>
        </div>
      )}
    </dialog>
  );
}
