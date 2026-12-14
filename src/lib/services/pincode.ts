import "server-only";
import { badRequest } from "../errors";

export interface PincodeInfo { pincode: string; district: string; state: string; areas: string[] }

// Only the 6-digit pincode is sent to India Post's public lookup; results are cached in memory.
const cache = new Map<string, PincodeInfo | null>();

export async function lookupPincode(pincode: string): Promise<PincodeInfo | null> {
  if (!/^[1-9]\d{5}$/.test(pincode)) throw badRequest("Enter a 6-digit pincode / 6 अंकों का पिनकोड");
  if (cache.has(pincode)) return cache.get(pincode)!;
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!res.ok) return null; // service down: the form lets the user type district/state
    const data = (await res.json()) as { Status?: string; PostOffice?: { Name: string; District: string; State: string }[] | null }[];
    const offices = data?.[0]?.Status === "Success" ? data[0].PostOffice ?? [] : [];
    const info = offices.length
      ? { pincode, district: offices[0].District, state: offices[0].State, areas: [...new Set(offices.map((o) => o.Name))].slice(0, 30) }
      : null;
    if (cache.size > 2000) cache.clear();
    cache.set(pincode, info);
    return info;
  } catch {
    return null;
  }
}
