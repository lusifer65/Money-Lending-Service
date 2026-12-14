// Money helpers. All amounts are integer paise.
export const toPaise = (rupees: number) => Math.round(rupees * 100);
export const toRupees = (paise: number) => paise / 100;

const fmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
export const inr = (paise: number | null | undefined) => (paise == null ? "—" : fmt.format(paise / 100));

const dfmt = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dtfmt = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const fmtDate = (d: Date | string | null | undefined) => (d ? dfmt.format(new Date(d)) : "—");
export const fmtDateTime = (d: Date | string | null | undefined) => (d ? dtfmt.format(new Date(d)) : "—");

/** YYYY-MM-DD for a date in India Standard Time. */
export function istDateKey(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

/** Start of the IST day (as a UTC Date) for a YYYY-MM-DD key. */
export function istDayStart(key: string): Date {
  return new Date(`${key}T00:00:00+05:30`);
}
export function istDayEnd(key: string): Date {
  return new Date(istDayStart(key).getTime() + 86_400_000);
}
