"use client";
import { useState } from "react";
import { api, useAction } from "@/lib/client";
import { tr } from "@/lib/lang-client";
import { AddressFields, OccupationPicker, PhotoInput, shrinkImage } from "./CustomerFields";
import { Field, FormError, UnsavedGuard } from "../FormBits";
import { T } from "../T";
import { Opt } from "../Opt";

// `doc` = the required KYC type behind a mandatory photo (admin may skip it, making it optional).
const PHOTOS = [
  { name: "photo", en: "Customer photo", hi: "ग्राहक फोटो", doc: "PHOTO" },
  { name: "aadhaarPhoto", en: "Aadhaar front", hi: "आधार (आगे)", doc: "AADHAAR" },
  { name: "aadhaarBackPhoto", en: "Aadhaar back", hi: "आधार (पीछे)", doc: "AADHAAR_BACK" },
  { name: "panPhoto", en: "PAN card", hi: "पैन कार्ड" },
  { name: "chequePhoto", en: "Bank cheque", hi: "बैंक चेक" },
] as { name: string; en: string; hi: string; doc?: string }[];

/**
 * Customer registration form. In a modal (`onCancel` given) the actions stick to the bottom of the
 * scrolling sheet so Save is always within thumb reach on a phone.
 */
export function CustomerForm({ collectors, basePath, onCancel, isAdmin = false }: { collectors?: { id: string; name: string }[]; basePath: string; onCancel?: () => void; isAdmin?: boolean }) {
  const { busy, error, run, setError } = useAction();
  const [bothSides, setBothSides] = useState(false);
  const skipped = (name: string) => bothSides && name === "aadhaarBackPhoto";
  const photos = PHOTOS.filter((p) => !skipped(p.name));
  const digitsOnly = (e: React.FormEvent<HTMLInputElement>) => { e.currentTarget.value = e.currentTarget.value.replace(/\D/g, ""); };
  return (
    <form
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        for (const p of PHOTOS) if (skipped(p.name)) form.delete(p.name);
        if (bothSides) form.set("aadhaarBothSides", "true");
        const has = (name: string) => !!(form.get(name) as File | null)?.size;
        for (const p of photos) if (!has(p.name)) form.delete(p.name);
        // Collectors must add the required photos. Admin may save without any document and add them
        // later; name and age are the only fields admin must fill.
        const missing = photos.filter((p) => p.doc && !has(p.name));
        if (missing.length && !isAdmin) {
          const en = missing.map((p) => p.en).join(", "), hi = missing.map((p) => p.hi).join(", ");
          setError(tr(`Please add: ${en}`, `कृपया जोड़ें: ${hi}`));
          return;
        }
        run(async () => {
          for (const p of photos) if (has(p.name)) form.set(p.name, await shrinkImage(form.get(p.name) as File));
          return api<{ id: string }>("/api/customers", { form });
        }, { redirect: (r) => `${basePath}/${r.id}` });
      }}
    >
      <UnsavedGuard />
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500"><T en="Basic details" hi="मूल विवरण" /></h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field en="Full name" hi="पूरा नाम" req><input name="name" className="input" required maxLength={100} /></Field>
          <Field en="Mobile" hi="मोबाइल" req={!isAdmin}><input name="mobile" className="input" inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} required={!isAdmin} onInput={digitsOnly} /></Field>
          <Field en="Age" hi="उम्र" hint="More than 20 years / 20 वर्ष से अधिक" req><input name="age" type="number" inputMode="numeric" min={21} max={80} className="input" required /></Field>
          <OccupationPicker canDelete={isAdmin} req={!isAdmin} />
          <Field en="Shop name (optional)" hi="दुकान का नाम (वैकल्पिक)"><input name="shopName" className="input" maxLength={100} /></Field>
        </div>
        {collectors && (
          <Field en="Assign collector" hi="कलेक्टर चुनें" hint="Can be assigned later / बाद में भी चुन सकते हैं">
            <select name="collectorId" className="input" defaultValue="">
              <Opt value="" en="No collector yet (stays with admin)" hi="अभी कोई नहीं (एडमिन के पास)" />
              {collectors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
      </div>
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500"><T en="Address" hi="पता" /></h2>
        <AddressFields req={!isAdmin} />
      </div>
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500"><T en="Photos" hi="फोटो" /></h2>
        <p className="text-xs text-zinc-500"><T en="Saved privately and encrypted. Aadhaar, PAN and cheque are visible to admin only." hi="सुरक्षित और एन्क्रिप्टेड। आधार, पैन व चेक केवल एडमिन देख सकते हैं।" /></p>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {PHOTOS.map((p) => <PhotoInput key={p.name} name={p.name} en={p.en} hi={p.hi} pdf={p.name !== "photo"} req={!!p.doc && !isAdmin} disabled={skipped(p.name)} />)}
        </div>
        <p className="text-xs text-zinc-500">{isAdmin
          ? <T en="All optional for admin: you can add them later from the customer's page. Aadhaar, PAN, cheque: JPG photo or PDF." hi="एडमिन के लिए सभी वैकल्पिक: बाद में ग्राहक के पेज से जोड़ सकते हैं। आधार, पैन, चेक: JPG फोटो या PDF।" />
          : <T en="* Required. PAN and cheque are optional. Aadhaar, PAN, cheque: JPG photo or PDF." hi="* ज़रूरी। पैन और चेक वैकल्पिक। आधार, पैन, चेक: JPG फोटो या PDF।" />}</p>
        <label className="flex items-start gap-2 text-sm leading-snug text-zinc-700">
          <input type="checkbox" checked={bothSides} onChange={(e) => setBothSides(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-brand-700" />
          <T en="Aadhaar front file already shows both sides (skip back)" hi="आधार (आगे) फ़ाइल में दोनों तरफ़ है (पीछे वाला छोड़ें)" />
        </label>
      </div>
      <div className="space-y-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500"><T en="KYC & bank (encrypted)" hi="KYC और बैंक (एन्क्रिप्टेड)" /></h2>
        <p className="text-xs text-zinc-500"><T en="Stored encrypted. Only the last 4 digits are shown later." hi="सुरक्षित रूप से एन्क्रिप्ट; बाद में केवल आखिरी 4 अंक दिखेंगे।" /></p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field en="Aadhaar number" hi="आधार नंबर" hint="12 digits, numbers only. Only with customer consent / केवल 12 अंक, ग्राहक की सहमति से"><input name="aadhaar" className="input tabular-nums" inputMode="numeric" pattern="[2-9][0-9]{11}" maxLength={12} autoComplete="off" onInput={digitsOnly} title="12 digits / 12 अंक" /></Field>
          <Field en="PAN (if available)" hi="पैन (यदि हो)"><input name="pan" className="input uppercase" maxLength={10} autoComplete="off" /></Field>
          <Field en="Bank account number" hi="बैंक खाता संख्या"><input name="bankAccount" className="input" inputMode="numeric" maxLength={18} autoComplete="off" onInput={digitsOnly} /></Field>
          <Field en="IFSC" hi="IFSC कोड"><input name="bankIfsc" className="input uppercase" maxLength={11} /></Field>
          <Field en="Bank name" hi="बैंक का नाम"><input name="bankName" className="input" maxLength={100} /></Field>
        </div>
      </div>
      {onCancel ? (
        <div className="sticky bottom-0 -mx-4 space-y-2 border-t border-zinc-100 bg-white/95 backdrop-blur px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6">
          <FormError error={error} />
          <div className="flex gap-2 sm:justify-end">
            <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={onCancel} disabled={busy}><T en="Cancel" hi="रद्द करें" /></button>
            <button className="btn-primary flex-[2] sm:flex-none" disabled={busy}><T en="Save customer" hi="ग्राहक सहेजें" /></button>
          </div>
        </div>
      ) : (
        <>
          <FormError error={error} />
          <button className="btn-primary w-full sm:w-auto" disabled={busy}><T en="Save customer" hi="ग्राहक सहेजें" /></button>
        </>
      )}
    </form>
  );
}
