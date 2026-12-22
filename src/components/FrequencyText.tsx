import { FREQUENCY_LABELS, type Frequency } from "@/lib/constants";
import { T } from "./T";

/** "Daily" / "Weekly" / "Every 5 days" / "One time" in the current language (lower-case English when inline). */
export function FrequencyText({ frequency, days, lower = false }: { frequency: string | null; days?: number | null; lower?: boolean }) {
  const l = frequency === "CUSTOM" && days
    ? { en: `Every ${days} days`, hi: `हर ${days} दिन में` }
    : FREQUENCY_LABELS[(frequency ?? "DAILY") as Frequency] ?? FREQUENCY_LABELS.DAILY;
  return <T en={lower ? l.en.toLowerCase() : l.en} hi={l.hi} />;
}
