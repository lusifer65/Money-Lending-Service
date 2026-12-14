import { DOC_LABELS, type DocType } from "./constants";
import { splitBi } from "./i18n";

/** Bilingual name of what an upload request asks for. */
export function requestLabel(r: { kind: string; docType: string | null }): { en: string; hi: string } {
  if (r.kind === "PAYMENT_PROOF") return { en: "Payment proof", hi: "भुगतान प्रमाण" };
  if (r.docType === "OTHER_KYC") return { en: "Other document", hi: "अन्य दस्तावेज़" };
  const label = DOC_LABELS[r.docType as DocType] ?? r.docType ?? "";
  return splitBi(label) ?? { en: label, hi: label };
}
