"use client";
import { useRef, useState } from "react";
import { api, useAction } from "@/lib/client";
import { tr } from "@/lib/lang-client";
import { FormError } from "../FormBits";
import { Icon } from "../Icon";
import { T } from "../T";
import { shrinkImage } from "./CustomerFields";

export const ATTACH_ACCEPT = "image/*,application/pdf,video/*,audio/*";
const MAX_FILES = 3;
const MEDIA_MB = 25, DOC_MB = 5;

const kindOf = (f: File) =>
  f.type.startsWith("video/") ? { en: "Video", hi: "वीडियो", icon: "VID" }
  : f.type.startsWith("audio/") ? { en: "Audio", hi: "ऑडियो", icon: "AUD" }
  : f.type === "application/pdf" ? { en: "PDF", hi: "PDF", icon: "PDF" }
  : { en: "Photo", hi: "फोटो", icon: "IMG" };

/** Checks one file on the phone first, so a big video is refused before a long upload. */
export function checkAttachment(f: File): string | null {
  const media = f.type.startsWith("video/") || f.type.startsWith("audio/");
  const okType = media || f.type.startsWith("image/") || f.type === "application/pdf";
  if (!okType) return tr(`${f.name}: only photo, PDF, video or audio`, `${f.name}: केवल फोटो, PDF, वीडियो या ऑडियो`);
  const cap = (media ? MEDIA_MB : DOC_MB) * 1024 * 1024;
  if (f.size > cap) return tr(`${f.name} is too large (max ${media ? MEDIA_MB : DOC_MB} MB)`, `${f.name} बहुत बड़ी है (अधिकतम ${media ? MEDIA_MB : DOC_MB} MB)`);
  return null;
}

/** Photos are shrunk on the phone; video / audio / PDF are sent as they are. */
export const prepareAttachment = (f: File) => (f.type.startsWith("image/") ? shrinkImage(f) : Promise.resolve(f));

const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** "Additional document" picker for the loan application: up to 3 photo / PDF / video / audio files. */
export function AttachmentPicker({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <span className="label"><T en="Additional document (optional)" hi="अतिरिक्त दस्तावेज़ (वैकल्पिक)" /></span>
      {files.length > 0 && (
        <ul className="mb-2 divide-y divide-zinc-100 rounded-xl ring-1 ring-zinc-200">
          {files.map((f, i) => {
            const k = kindOf(f);
            return (
              <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-zinc-100 text-[10px] font-bold text-zinc-500">{k.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{f.name}</div>
                  <div className="text-xs text-zinc-500"><T en={k.en} hi={k.hi} /> · {fmtSize(f.size)}</div>
                </div>
                <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={tr("Remove", "हटाएं")}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-red-600">×</button>
              </li>
            );
          })}
        </ul>
      )}
      {files.length < MAX_FILES && (
        <button type="button" onClick={() => ref.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-200 px-3 py-3 text-sm font-semibold text-zinc-600 hover:border-brand-300 hover:text-brand-700">
          <Icon name="upload" className="h-4 w-4" /><T en="Add photo, PDF, video or audio" hi="फोटो, PDF, वीडियो या ऑडियो जोड़ें" />
        </button>
      )}
      <input ref={ref} type="file" accept={ATTACH_ACCEPT} multiple hidden onChange={(e) => {
        const picked = [...(e.target.files ?? [])];
        e.target.value = "";
        const bad = picked.map(checkAttachment).find(Boolean) ?? null;
        setErr(bad);
        if (bad) return;
        const next = [...files, ...picked].slice(0, MAX_FILES);
        if (files.length + picked.length > MAX_FILES) setErr(tr(`Up to ${MAX_FILES} files`, `अधिकतम ${MAX_FILES} फ़ाइलें`));
        onChange(next);
      }} />
      <p className="mt-1 text-xs text-zinc-500">
        {err ? <span className="text-red-700">{err}</span> : <T en={`Up to ${MAX_FILES} files. Video / audio max ${MEDIA_MB} MB, photo / PDF max ${DOC_MB} MB. Only staff can see them.`} hi={`अधिकतम ${MAX_FILES} फ़ाइलें। वीडियो / ऑडियो ${MEDIA_MB} MB, फोटो / PDF ${DOC_MB} MB तक। केवल स्टाफ देख सकता है।`} />}
      </p>
    </div>
  );
}

/** Loan page (staff): add one more file to an existing loan. */
export function AddLoanAttachment({ loanId }: { loanId: string }) {
  const { busy, error, success, run } = useAction();
  const ref = useRef<HTMLInputElement>(null);
  const [localErr, setLocalErr] = useState<string | null>(null);
  return (
    <div className="mt-4 border-t border-zinc-100 pt-4">
      <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="btn-secondary min-h-10 text-sm">
        <Icon name="upload" className="h-4 w-4" />
        {busy ? <T en="Uploading…" hi="अपलोड हो रहा है…" /> : <T en="Add document (photo, PDF, video, audio)" hi="दस्तावेज़ जोड़ें (फोटो, PDF, वीडियो, ऑडियो)" />}
      </button>
      <input ref={ref} type="file" accept={ATTACH_ACCEPT} hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        const bad = checkAttachment(f);
        setLocalErr(bad);
        if (bad) return;
        run(async () => {
          const fd = new FormData();
          fd.set("file", await prepareAttachment(f));
          return api(`/api/loans/${loanId}/attachments`, { form: fd });
        }, { message: "Uploaded / अपलोड हो गया" });
      }} />
      <div className="mt-2"><FormError error={localErr ?? error} success={localErr ? undefined : success} /></div>
    </div>
  );
}
