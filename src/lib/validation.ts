import { z } from "zod";
import { DOC_TYPES, FREQUENCIES, PAYMENT_METHODS, DISBURSEMENT_MODES, MAX_DISBURSEMENT_PARTS, MISSED_REASONS } from "./constants";

// Strip control characters and trim free text.
const clean = (max: number, min = 1) =>
  z
    .string()
    .transform((s) => s.replace(/[\u0000-\u001f\u007f]/g, " ").trim())
    .pipe(z.string().min(min, "Required / आवश्यक").max(max));
const optionalClean = (max: number) =>
  z
    .string()
    .optional()
    .transform((s) => (s ? s.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : undefined))
    .pipe(z.string().max(max).optional())
    .transform((s) => (s ? s : undefined));

export const mobileSchema = z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile / सही मोबाइल नंबर");

// Verhoeff checksum used by Aadhaar numbers.
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export function verhoeffValid(num: string): boolean {
  let c = 0;
  const digits = num.split("").reverse().map(Number);
  for (let i = 0; i < digits.length; i++) c = D[c][P[i % 8][digits[i]]];
  return c === 0;
}

export const aadhaarSchema = z
  .string()
  .trim()
  .regex(/^\d{12}$/, "Aadhaar must be exactly 12 digits, numbers only / आधार में केवल 12 अंक")
  .regex(/^[2-9]/, "Aadhaar cannot start with 0 or 1 / आधार 0 या 1 से शुरू नहीं होता")
  .refine(verhoeffValid, "Invalid Aadhaar number / आधार नंबर गलत");

export const panSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, "Invalid PAN / पैन गलत");
export const ifscSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid IFSC / IFSC गलत");
export const bankAccountSchema = z.string().trim().regex(/^\d{9,18}$/, "Account number must be 9-18 digits / खाता संख्या गलत");

const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

/** Rupee amount (as typed) -> integer paise. */
export const rupeesToPaise = (max = 10_000_000) =>
  z.coerce
    .number({ message: "Enter an amount / राशि भरें" })
    .positive("Amount must be more than 0 / राशि 0 से अधिक")
    .max(max, "Amount too large")
    .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, "Max 2 decimal places")
    .transform((n) => Math.round(n * 100));

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use date format YYYY-MM-DD")
  .refine((s) => { const d = new Date(`${s}T00:00:00Z`); return !isNaN(d.getTime()) && d.toISOString().startsWith(s); }, "Invalid date / तारीख गलत");

export const pincodeSchema = z.string().trim().regex(/^[1-9]\d{5}$/, "Enter a 6-digit pincode / 6 अंकों का पिनकोड");

// Only name and age are always needed. Collectors must also fill the contact fields (checked in createCustomer).
export const customerCreateSchema = z.object({
  name: clean(100, 2),
  mobile: z.preprocess(emptyToUndef, mobileSchema.optional()),
  address: z.preprocess(emptyToUndef, clean(300, 3).optional()), // house / street / village
  pincode: z.preprocess(emptyToUndef, pincodeSchema.optional()),
  district: z.preprocess(emptyToUndef, clean(60, 2).optional()),
  state: z.preprocess(emptyToUndef, clean(60, 2).optional()),
  age: z.coerce.number().int().min(21, "Age must be more than 20 / उम्र 20 वर्ष से अधिक हो").max(80),
  occupation: z.preprocess(emptyToUndef, clean(100, 2).optional()),
  shopName: optionalClean(100),
  aadhaarBothSides: z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean()).optional(),
  // Admin only: required documents to treat as optional for this customer (comma-separated in forms).
  kycOptional: z.preprocess((v) => (typeof v === "string" ? v.split(",").filter(Boolean) : v), z.array(z.enum(["PHOTO", "AADHAAR", "AADHAAR_BACK"])).max(3)).optional(),
  bankAccount: z.preprocess(emptyToUndef, bankAccountSchema.optional()),
  bankIfsc: z.preprocess(emptyToUndef, ifscSchema.optional()),
  bankName: optionalClean(100),
  aadhaar: z.preprocess(emptyToUndef, aadhaarSchema.optional()),
  pan: z.preprocess(emptyToUndef, panSchema.optional()),
  collectorId: z.preprocess(emptyToUndef, z.string().cuid().optional()), // admin only
});

export const customerUpdateSchema = customerCreateSchema.partial().omit({ collectorId: true });

const optionalDays = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().min(1).max(365).optional());

export const loanApplicationSchema = z.object({
  customerId: z.string().cuid(),
  requestedAmount: rupeesToPaise(1_000_000),
  // Total the collector proposes to collect back; interest = this − requestedAmount. Admin confirms on approval.
  totalToCollect: rupeesToPaise(2_000_000),
  frequency: z.enum(FREQUENCIES).default("DAILY"),
  // DAILY: number of days · WEEKLY: number of weeks · ONE_TIME: ignored (always 1) · CUSTOM: total days ÷ days between collections
  requestedInstalments: z.coerce.number().int().min(1).max(365),
  termDays: optionalDays, // ONE_TIME: repay after this many days · CUSTOM: collect every this many days
  // Optional: defaults to 1% of amount given; collector may set 0.5%–2% (checked in the service).
  processingFee: z.coerce.number().min(0).max(100_000).transform((n) => Math.round(n * 100)).optional(),
  skipSundays: z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean()),
  purpose: clean(300, 3),
});

export const checklistSchema = z.object({
  kyc: z.boolean(),
  affordability: z.boolean(),
  documents: z.boolean(),
  fraud: z.boolean(),
});

export const termsSchema = z.object({
  principal: rupeesToPaise(1_000_000),
  totalToCollect: rupeesToPaise(2_000_000),
  processingFee: z.coerce.number().min(0).max(100_000).transform((n) => Math.round(n * 100)),
  frequency: z.enum(FREQUENCIES),
  instalmentCount: z.coerce.number().int().min(1).max(365),
  termDays: optionalDays,
  skipSundays: z.coerce.boolean().default(false),
});

// Part of the money taken from collections on other loans (rupees -> paise); the rest is own money.
const fromCollections = z.preprocess(emptyToUndef, z.coerce.number().min(0).max(1_000_000).transform((n) => Math.round(n * 100)).optional());

export const decisionSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("APPROVE"), reason: optionalClean(500), checklist: checklistSchema.partial().default({}), terms: termsSchema,
    givenOn: z.preprocess(emptyToUndef, isoDate.optional()), firstDueDate: z.preprocess(emptyToUndef, isoDate.optional()), fromCollections }),
  z.object({ decision: z.literal("REJECT"), reason: clean(500, 3), checklist: checklistSchema.partial().optional() }),
]);

/** Collector's commission on a loan: 0 or more. A blank box is an error, not 0. */
export const commissionSchema = z.object({
  amount: z.preprocess((v) => (v === null || typeof v === "boolean" ? undefined : emptyToUndef(v)), z.coerce.number({ message: "Enter an amount / राशि भरें" })
    .min(0, "Commission cannot be less than 0 / कमीशन 0 से कम नहीं हो सकता").max(1_000_000, "Amount too large / राशि बहुत बड़ी है")
    .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, "Max 2 decimal places")
    .transform((n) => Math.round(n * 100))),
});

const disbursementPart = z.object({
  amount: rupeesToPaise(1_000_000),
  mode: z.enum(DISBURSEMENT_MODES),
  reference: clean(64, 4),
  companyAccountId: z.string().cuid("Select company account / कंपनी खाता चुनें"),
});

// `parts` arrives as JSON text in the form (one entry per account paid from). A single payment may
// also be sent as plain amount / mode / reference / companyAccountId fields.
export const disburseSchema = z.preprocess((v) => {
  if (!v || typeof v !== "object") return v;
  const f = v as Record<string, unknown>;
  if (f.parts === undefined) return { ...f, parts: [{ amount: f.amount, mode: f.mode, reference: f.reference, companyAccountId: f.companyAccountId }] };
  if (typeof f.parts !== "string") return f;
  try { return { ...f, parts: JSON.parse(f.parts) }; } catch { return { ...f, parts: null }; }
}, z.object({
  parts: z.array(disbursementPart).min(1).max(MAX_DISBURSEMENT_PARTS),
  disbursedOn: isoDate,
  firstDueDate: isoDate,
  fromCollections,
}));

export const paymentSchema = z.object({
  loanId: z.string().cuid(),
  amount: rupeesToPaise(1_000_000),
  paidOn: isoDate,
  method: z.enum(PAYMENT_METHODS),
  referenceNo: optionalClean(64),
  bookReceiptNo: optionalClean(32),
  companyAccountId: z.preprocess(emptyToUndef, z.string().cuid().optional()),
  idempotencyKey: z.string().uuid(),
  note: optionalClean(300),
});

// Customers can send a payment proof only when staff asked for one (requestId).
export const customerProofSchema = paymentSchema.pick({
  loanId: true, amount: true, paidOn: true, method: true, referenceNo: true, idempotencyKey: true, note: true,
}).extend({ requestId: z.string().cuid() });

export const uploadRequestSchema = z.object({
  customerId: z.string().cuid(),
  kind: z.enum(["DOCUMENT", "PAYMENT_PROOF"]),
  docType: z.enum(DOC_TYPES).optional(),
  loanId: z.string().cuid().optional(),
  message: optionalClean(200),
});

export const missedCollectionSchema = z.object({ reason: z.enum(MISSED_REASONS), note: optionalClean(200), day: isoDate.optional() });
export const paymentDateSchema = z.object({ paidOn: isoDate, reason: z.string().trim().min(3, "Give a reason / कारण लिखें").max(300) });

export const kycOptionalSchema = z.object({ type: z.enum(["PHOTO", "AADHAAR", "AADHAAR_BACK"]), optional: z.boolean() });

export const handoverSchema = z.object({
  collectorId: z.string().cuid(),
  amount: rupeesToPaise(10_000_000),
  receivedOn: isoDate,
  method: z.enum(PAYMENT_METHODS),
  referenceNo: optionalClean(64),
  note: optionalClean(300),
  idempotencyKey: z.string().uuid(),
});

export const reviewPaymentSchema = z.object({ action: z.enum(["CONFIRM", "REJECT"]), note: optionalClean(300) });

export const documentUploadSchema = z.object({
  type: z.enum(DOC_TYPES),
  customerId: z.preprocess(emptyToUndef, z.string().cuid().optional()),
  loanId: z.preprocess(emptyToUndef, z.string().cuid().optional()),
  // Aadhaar front upload only: this one file shows both sides.
  bothSides: z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean()).optional(),
});

export const passwordSchema = z
  .string()
  .min(10, "At least 10 characters / कम से कम 10 अक्षर")
  .max(128)
  .regex(/[a-z]/, "Add a lowercase letter")
  .regex(/[A-Z]/, "Add an uppercase letter")
  .regex(/\d/, "Add a number");

export const collectorCreateSchema = z.object({
  name: clean(100, 2),
  mobile: mobileSchema,
  email: z.preprocess(emptyToUndef, z.string().trim().toLowerCase().email().optional()),
  password: passwordSchema,
});

export const collectorUpdateSchema = z.object({
  name: clean(100, 2).optional(),
  mobile: mobileSchema.optional(),
  email: z.preprocess(emptyToUndef, z.string().trim().toLowerCase().email().optional()),
  status: z.enum(["ACTIVE", "DISABLED"]).optional(),
  password: z.preprocess(emptyToUndef, passwordSchema.optional()),
});

export const companyAccountSchema = z.object({
  label: clean(80, 2),
  type: z.enum(["BANK", "UPI"]),
  accountMasked: clean(60, 3),
  active: z.coerce.boolean().default(true),
});

export const grievanceSchema = z.object({ subject: clean(120, 3), message: clean(2000, 10) });
export const grievanceResolveSchema = z.object({ response: clean(2000, 3) });

export const staffLoginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(3).max(120),
  password: z.string().min(1).max(128),
});
const COMMON_PASSWORDS = new Set(["password1", "password123", "12345678a", "abc12345", "qwerty123", "india123", "welcome1", "admin123", "pass1234", "loan1234"]);
/** Customer password: easier than staff rules (daily borrowers), but no trivial ones. */
export const customerPasswordSchema = z
  .string()
  .min(8, "At least 8 characters / कम से कम 8 अक्षर")
  .max(128)
  .regex(/[A-Za-z]/, "Add at least one letter / कम से कम एक अक्षर जोड़ें")
  .regex(/\d/, "Add at least one number / कम से कम एक अंक जोड़ें")
  .refine((p) => !COMMON_PASSWORDS.has(p.toLowerCase()), "Too common, choose another / बहुत आम पासवर्ड, दूसरा चुनें");
export const customerLoginSchema = z.object({ mobile: mobileSchema, password: z.string().min(1).max(128) });
export const passwordSetupSchema = z.object({
  mobile: mobileSchema,
  code: z.string().trim().min(8).max(12),
  password: customerPasswordSchema,
});
export const passwordChangeSchema = z.object({ current: z.string().min(1).max(128), password: customerPasswordSchema });

