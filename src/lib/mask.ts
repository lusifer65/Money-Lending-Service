// Pure masking helpers (safe to import anywhere).
export const maskAadhaar = (last4?: string | null) => (last4 ? `XXXX XXXX ${last4}` : "—");
export const maskAccount = (last4?: string | null) => (last4 ? `XXXXXX${last4}` : "—");
export const maskPan = (last4?: string | null) => (last4 ? `XXXXXX${last4}` : "—");
export const maskMobile = (m?: string | null) => (m && m.length >= 4 ? `XXXXXX${m.slice(-4)}` : "—");
