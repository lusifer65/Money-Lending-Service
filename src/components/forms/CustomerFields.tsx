"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import { tr } from "@/lib/lang-client";
import { T } from "../T";
import { Icon } from "../Icon";
import { Req } from "../FormBits";

/**
 * "Business / occupation": type to filter the shared list or enter a new one.
 * A new value joins the list when the customer is saved. Admins can remove options (×).
 */
export function OccupationPicker({ canDelete = false, req = true }: { canDelete?: boolean; req?: boolean }) {
  const [options, setOptions] = useState<{ id: string; name: string }[]>([]);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<{ occupations: { id: string; name: string }[] }>("/api/occupations").then((r) => setOptions(r.occupations)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);

  const q = value.trim().toLowerCase();
  const shown = useMemo(() => options.filter((o) => !q || o.name.toLowerCase().includes(q)), [options, q]);
  const isNew = q.length >= 2 && !options.some((o) => o.name.toLowerCase() === q);

  async function remove(o: { id: string; name: string }) {
    if (!confirm(tr(`Remove "${o.name}" from the list?`, `"${o.name}" सूची से हटाएं?`))) return;
    try {
      await api(`/api/occupations/${o.id}`, { method: "DELETE" });
      setOptions((all) => all.filter((x) => x.id !== o.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }

  return (
    <div className="block" ref={box}>
      <label htmlFor="occupation" className="label"><T en="Business / occupation" hi="व्यवसाय / काम" />{req && <Req />}</label>
      <div className="relative">
        <input
          id="occupation" name="occupation" className="input pr-9" required={req} minLength={2} maxLength={100} autoComplete="off"
          value={value} placeholder={tr("Choose or type", "चुनें या लिखें")}
          onChange={(e) => { setValue(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
          role="combobox" aria-expanded={open} aria-controls="occupation-list"
        />
        <button type="button" tabIndex={-1} onClick={() => setOpen((o) => !o)} className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-zinc-400" aria-label={tr("Show list", "सूची दिखाएं")}>
          <Icon name="chevronDown" className="h-4 w-4" />
        </button>
        {open && (shown.length > 0 || isNew) && (
          <ul id="occupation-list" role="listbox" className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl bg-white p-1 shadow-pop ring-1 ring-zinc-900/10">
            {isNew && (
              <li className="px-3 py-2 text-xs text-brand-700">
                <T en={`"${value.trim()}" will be added to the list`} hi={`"${value.trim()}" सूची में जुड़ जाएगा`} />
              </li>
            )}
            {shown.map((o) => (
              <li key={o.id} role="option" aria-selected={o.name === value} className="flex items-center rounded-lg hover:bg-zinc-50">
                <button type="button" className="flex-1 px-3 py-2 text-left text-sm" onClick={() => { setValue(o.name); setOpen(false); }}>{o.name}</button>
                {canDelete && (
                  <button type="button" onClick={() => remove(o)} className="mr-1 rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600" aria-label={tr(`Remove ${o.name}`, `${o.name} हटाएं`)}>
                    <Icon name="x" className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <span className="hint block text-red-600">{error}</span>}
    </div>
  );
}

/** Address line + pincode; district and state fill in from the pincode (still editable). */
export function AddressFields({ req = true }: { req?: boolean }) {
  const [pin, setPin] = useState("");
  const [district, setDistrict] = useState("");
  const [state, setState] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "found" | "notfound">("idle");
  // Filled automatically from the pincode; typing is allowed only if the lookup finds nothing.
  const locked = status !== "notfound";

  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(pin)) { setStatus("idle"); setDistrict(""); setState(""); return; }
    let live = true;
    setStatus("loading");
    api<{ found: boolean; district?: string; state?: string }>(`/api/pincode/${pin}`)
      .then((r) => {
        if (!live) return;
        if (r.found) { setDistrict(r.district ?? ""); setState(r.state ?? ""); setStatus("found"); }
        else setStatus("notfound");
      })
      .catch(() => live && setStatus("notfound"));
    return () => { live = false; };
  }, [pin]);

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="label"><T en="House / street / village" hi="मकान / गली / गांव" />{req && <Req />}</span>
        <input name="address" className="input" required={req} minLength={3} maxLength={300} autoComplete="street-address" />
      </label>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <label className="col-span-2 block sm:col-span-1">
          <span className="label"><T en="Pincode" hi="पिनकोड" />{req && <Req />}</span>
          <input name="pincode" className="input tabular-nums" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} required={req}
            value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} autoComplete="postal-code" />
          <span className="hint block">
            {status === "loading" && <T en="Finding district…" hi="ज़िला खोज रहे हैं…" />}
            {status === "found" && <span className="text-brand-700"><T en="District and state filled in" hi="ज़िला और राज्य भर दिए" /></span>}
            {status === "notfound" && <span className="text-amber-700"><T en="Not found. Please type district and state." hi="नहीं मिला। ज़िला और राज्य लिखें।" /></span>}
          </span>
        </label>
        <label className="block">
          <span className="label"><T en="District" hi="ज़िला" />{req && <Req />}</span>
          <input name="district" className={`input ${locked ? "bg-zinc-50 text-zinc-600" : ""}`} required={req} minLength={2} maxLength={60} value={district} readOnly={locked} tabIndex={locked ? -1 : undefined}
            placeholder={locked ? tr("Fills from pincode", "पिनकोड से भरेगा") : ""} onChange={(e) => setDistrict(e.target.value)} />
        </label>
        <label className="block">
          <span className="label"><T en="State" hi="राज्य" />{req && <Req />}</span>
          <input name="state" className={`input ${locked ? "bg-zinc-50 text-zinc-600" : ""}`} required={req} minLength={2} maxLength={60} value={state} readOnly={locked} tabIndex={locked ? -1 : undefined}
            placeholder={locked ? tr("Fills from pincode", "पिनकोड से भरेगा") : ""} onChange={(e) => setState(e.target.value)} />
        </label>
      </div>
    </div>
  );
}

/** Shrinks a phone photo to at most 1600px (JPEG) so three photos upload quickly. PDFs pass through. */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 400_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

/** One photo slot with a preview. Opens the camera or gallery on phones. */
export function PhotoInput({ name, en, hi, pdf = false, req = true, disabled = false }: { name: string; en: string; hi: string; pdf?: boolean; req?: boolean; disabled?: boolean }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return (
    <label className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-zinc-200 p-2 text-center sm:p-2.5 transition-colors has-[:focus-visible]:border-brand-600 ${disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer hover:border-brand-400"}`}>
      <input
        type="file" name={name} className="sr-only" disabled={disabled} accept={pdf ? "image/jpeg,image/*,application/pdf" : "image/*"}
        onChange={(e) => {
          const f = e.target.files?.[0];
          setFileName(f?.name ?? "");
          setPreview(f && f.type.startsWith("image/") ? URL.createObjectURL(f) : null);
        }}
      />
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="h-16 w-full rounded-xl object-cover sm:h-20" />
      ) : (
        <span className="flex h-16 w-full items-center justify-center rounded-xl bg-zinc-50 text-zinc-400 sm:h-20">
          {fileName ? <Icon name="file" className="h-7 w-7" /> : <Icon name="upload" className="h-6 w-6" />}
        </span>
      )}
      <span className="text-xs font-semibold leading-tight text-zinc-700"><T en={en} hi={hi} />{req && !disabled && <Req />}</span>
      <span className="w-full truncate text-[11px] text-zinc-500">{fileName ? <T en="Tap to change" hi="बदलने के लिए दबाएं" /> : <T en="Tap to add" hi="जोड़ने के लिए दबाएं" />}</span>
    </label>
  );
}
