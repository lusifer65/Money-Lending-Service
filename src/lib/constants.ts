// Shared enums and bilingual labels (safe for client and server).

export const ROLES = ["ADMIN", "COLLECTOR", "CUSTOMER"] as const;
export type Role = (typeof ROLES)[number];

export const LOAN_STATUSES = [
  "DRAFT", "KYC_PENDING", "SUBMITTED", "APPROVED", "REJECTED",
  "DISBURSED", "ACTIVE", "OVERDUE", "CLOSED", "WRITTEN_OFF",
] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

/** Loans on which repayments can be collected. */
export const REPAYABLE_STATUSES: LoanStatus[] = ["DISBURSED", "ACTIVE", "OVERDUE"];

export const STATUS_LABELS: Record<LoanStatus, { en: string; hi: string; tone: string }> = {
  DRAFT: { en: "Draft", hi: "ड्राफ्ट", tone: "gray" },
  KYC_PENDING: { en: "KYC Pending", hi: "KYC बाकी", tone: "amber" },
  SUBMITTED: { en: "Submitted", hi: "जमा / समीक्षा में", tone: "blue" },
  APPROVED: { en: "Approved", hi: "स्वीकृत", tone: "teal" },
  REJECTED: { en: "Rejected", hi: "अस्वीकृत", tone: "red" },
  DISBURSED: { en: "Disbursed", hi: "राशि जारी", tone: "indigo" },
  ACTIVE: { en: "Active", hi: "चालू", tone: "green" },
  OVERDUE: { en: "Overdue", hi: "बकाया", tone: "red" },
  CLOSED: { en: "Closed", hi: "बंद", tone: "gray" },
  WRITTEN_OFF: { en: "Written Off", hi: "बट्टे खाते", tone: "slate" },
};

export const PAYMENT_METHODS = ["CASH", "UPI", "BANK_TRANSFER"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash / नकद",
  UPI: "UPI",
  BANK_TRANSFER: "Bank Transfer / बैंक ट्रांसफर",
};

export const PAYMENT_STATUS_LABELS: Record<string, { en: string; hi: string; tone: string }> = {
  CONFIRMED: { en: "Confirmed", hi: "पुष्टि", tone: "green" },
  PENDING: { en: "Pending Verification", hi: "जांच बाकी", tone: "amber" },
  REJECTED: { en: "Rejected", hi: "अस्वीकृत", tone: "red" },
};

export const DOC_TYPES = [
  "PHOTO", "AADHAAR", "AADHAAR_BACK", "PAN", "ADDRESS_PROOF", "CANCELLED_CHEQUE", "OTHER_KYC",
  "DISBURSEMENT_PROOF", "PAYMENT_PROOF",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const KYC_DOC_TYPES: DocType[] = ["PHOTO", "AADHAAR", "AADHAAR_BACK", "PAN", "ADDRESS_PROOF", "CANCELLED_CHEQUE", "OTHER_KYC"];
/** Offered in the upload list (older types stay accepted for existing records). */
export const KYC_UPLOAD_TYPES: DocType[] = ["PHOTO", "AADHAAR", "AADHAAR_BACK", "PAN", "CANCELLED_CHEQUE"];
/**
 * Required before a loan application can be submitted. AADHAAR_BACK is skipped when one file has
 * both sides; an admin can also make any of these optional for one customer (Customer.kycOptional).
 */
export const REQUIRED_KYC: DocType[] = ["PHOTO", "AADHAAR", "AADHAAR_BACK"];
/** Highly sensitive: never viewable by collectors or customers. */
export const SENSITIVE_DOC_TYPES: DocType[] = ["AADHAAR", "AADHAAR_BACK", "PAN", "ADDRESS_PROOF", "CANCELLED_CHEQUE", "OTHER_KYC"];

export const DOC_LABELS: Record<DocType, string> = {
  PHOTO: "Customer Photo / ग्राहक फोटो",
  AADHAAR: "Aadhaar (front) / आधार (आगे)",
  AADHAAR_BACK: "Aadhaar (back) / आधार (पीछे)",
  PAN: "PAN Card / पैन कार्ड",
  ADDRESS_PROOF: "Address Proof / पता प्रमाण",
  CANCELLED_CHEQUE: "Cancelled Cheque / रद्द चेक",
  OTHER_KYC: "Other KYC / अन्य KYC",
  DISBURSEMENT_PROOF: "Disbursement Proof / भुगतान प्रमाण",
  PAYMENT_PROOF: "Payment Proof / भुगतान स्क्रीनशॉट",
};

/** How the customer repays: every day, once a week, or all at once on one date. */
export const FREQUENCIES = ["DAILY", "WEEKLY", "ONE_TIME"] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const FREQUENCY_LABELS: Record<Frequency, { en: string; hi: string }> = {
  DAILY: { en: "Daily", hi: "रोज़ (दैनिक)" },
  WEEKLY: { en: "Weekly", hi: "हफ्ते में एक बार" },
  ONE_TIME: { en: "One time", hi: "एक बार में" },
};
/** Label for one instalment's amount, e.g. "Per day". */
export const PER_INSTALMENT_LABELS: Record<Frequency, { en: string; hi: string }> = {
  DAILY: { en: "Per day", hi: "प्रति दिन" },
  WEEKLY: { en: "Per week", hi: "प्रति हफ्ता" },
  ONE_TIME: { en: "One payment", hi: "एक बार का भुगतान" },
};

export const DISBURSEMENT_MODES = ["UPI", "BANK_TRANSFER", "CHEQUE"] as const;

/** Why money did not come in on a day ("Not received"). Neutral wording only. */
export const MISSED_REASONS = ["NOT_HOME", "NO_MONEY", "PROMISED_LATER", "SHOP_CLOSED", "OTHER"] as const;
export type MissedReason = (typeof MISSED_REASONS)[number];
export const MISSED_REASON_LABELS: Record<MissedReason, { en: string; hi: string }> = {
  NOT_HOME: { en: "Not at home", hi: "घर पर नहीं" },
  NO_MONEY: { en: "No money today", hi: "आज पैसे नहीं" },
  PROMISED_LATER: { en: "Will pay later", hi: "बाद में देंगे" },
  SHOP_CLOSED: { en: "Shop closed", hi: "दुकान बंद" },
  OTHER: { en: "Other", hi: "अन्य" },
};
