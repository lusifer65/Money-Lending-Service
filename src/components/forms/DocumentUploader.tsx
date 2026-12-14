"use client";
import { useRef, useState } from "react";
import { api, useAction } from "@/lib/client";
import { DOC_LABELS, KYC_UPLOAD_TYPES, type DocType } from "@/lib/constants";
import { Field, FormError } from "../FormBits";
import { T } from "../T";
import { Opt } from "../Opt";
import { splitBi } from "@/lib/i18n";
import { shrinkImage } from "./CustomerFields";

export function DocumentUploader({ customerId, existing }: { customerId: string; existing: string[] }) {
  const { busy, error, success, run } = useAction();
  const [type, setType] = useState<DocType>(KYC_UPLOAD_TYPES.find((t) => !existing.includes(t)) ?? "PHOTO");
  const [bothSides, setBothSides] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const file = fileRef.current?.files?.[0];
        if (!file) return;
        const fd = new FormData();
        fd.set("type", type);
        fd.set("customerId", customerId);
        fd.set("file", file);
        if (type === "AADHAAR") fd.set("bothSides", String(bothSides));
        run(async () => { fd.set("file", await shrinkImage(file)); return api("/api/documents", { form: fd }); }, { message: "Uploaded / अपलोड हो गया" }).then(() => { if (fileRef.current) fileRef.current.value = ""; });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field en="Document type" hi="दस्तावेज़ प्रकार">
          <select className="input" value={type} onChange={(e) => setType(e.target.value as DocType)}>
            {KYC_UPLOAD_TYPES.map((t) => <Opt key={t} value={t} en={(splitBi(DOC_LABELS[t])?.en ?? DOC_LABELS[t]) + (existing.includes(t) ? " ✓" : "")} hi={(splitBi(DOC_LABELS[t])?.hi ?? DOC_LABELS[t]) + (existing.includes(t) ? " ✓" : "")} />)}
          </select>
        </Field>
        <Field en="File (JPG or PDF, max 5 MB)" hi="फ़ाइल (JPG या PDF)">
          <input ref={fileRef} type="file" className="input" accept={type === "PHOTO" ? "image/*" : "image/*,application/pdf"} capture={type === "PHOTO" ? "environment" : undefined} required />
        </Field>
      </div>
      {type === "AADHAAR" && (
        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input type="checkbox" checked={bothSides} onChange={(e) => setBothSides(e.target.checked)} className="h-4 w-4 accent-brand-700" />
          <T en="This file shows both sides of Aadhaar (no separate back needed)" hi="इस फ़ाइल में आधार के दोनों तरफ़ हैं (पीछे वाला अलग नहीं चाहिए)" />
        </label>
      )}
      <FormError error={error} success={success} />
      <button className="btn-primary" disabled={busy}><T en="Upload" hi="अपलोड करें" /></button>
    </form>
  );
}
