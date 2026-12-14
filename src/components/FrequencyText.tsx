import { FREQUENCY_LABELS, type Frequency } from "@/lib/constants";
import { T } from "./T";

/** "Daily" / "Weekly" / "One time" in the current language (lower-case English when inline). */
export function FrequencyText({ frequency, lower = false }: { frequency: string | null; lower?: boolean }) {
  const l = FREQUENCY_LABELS[(frequency ?? "DAILY") as Frequency] ?? FREQUENCY_LABELS.DAILY;
  return <T en={lower ? l.en.toLowerCase() : l.en} hi={l.hi} />;
}
