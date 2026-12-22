import { inr } from "@/lib/money";
import type { Frequency } from "@/lib/constants";
import { T } from "./T";

/** 1st, 2nd, 3rd, 5th, 11th, 21st … */
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** What the customer pays each time, e.g. "₹1,400 / 5th day" with "₹280 per day" below. */
export function RepayAmount({ instalmentPaise, lastInstalmentPaise, frequency, termDays }: { instalmentPaise: number; lastInstalmentPaise?: number; frequency: Frequency; termDays?: number | null }) {
  const n = termDays ?? 0;
  const gap = frequency === "DAILY" ? 1 : frequency === "WEEKLY" ? 7 : n;
  const unit = frequency === "DAILY" ? { en: "day", hi: "दिन" }
    : frequency === "WEEKLY" ? { en: "week", hi: "हफ्ता" }
    : frequency === "CUSTOM" ? { en: `${ordinal(n)} day`, hi: `हर ${n} दिन` }
    : { en: `once, after ${n} days`, hi: `एक बार, ${n} दिन बाद` };
  return (
    <>
      <b className="text-base">{inr(instalmentPaise)}</b> <span className="text-sm text-zinc-600">/ <T {...unit} /></span>
      {gap > 1 && <span className="block text-xs text-zinc-500">{inr(Math.round(instalmentPaise / gap))} <T en="per day" hi="प्रति दिन" /></span>}
      {lastInstalmentPaise != null && lastInstalmentPaise !== instalmentPaise && <span className="block text-xs text-zinc-500"><T en="last" hi="अंतिम" /> {inr(lastInstalmentPaise)}</span>}
    </>
  );
}
