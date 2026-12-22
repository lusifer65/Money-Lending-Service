import "server-only";
import type { Prisma } from "@prisma/client";
import type { SessionUser } from "./auth-types";
import { SENSITIVE_DOC_TYPES, type DocType } from "./constants";

// Every query for customer-owned data goes through these filters, so a user can never
// reach another user's records by changing an id in a URL or API call.

const NONE = "__no_access__";

export function customerScope(user: SessionUser): Prisma.CustomerWhereInput {
  switch (user.role) {
    case "ADMIN":
      return {};
    case "COLLECTOR":
      return { collectorId: user.id };
    case "CUSTOMER":
      return { id: user.customerId ?? NONE };
  }
}

export function loanScope(user: SessionUser): Prisma.LoanWhereInput {
  switch (user.role) {
    case "ADMIN":
      return {};
    case "COLLECTOR":
      return { collectorId: user.id };
    case "CUSTOMER":
      // Customers never see applications before approval decisions are final.
      return { customerId: user.customerId ?? NONE, status: { notIn: ["DRAFT", "KYC_PENDING"] } };
  }
}

export function paymentScope(user: SessionUser): Prisma.PaymentWhereInput {
  return { loan: loanScope(user) };
}

/** Which document types a role may open (after ownership is confirmed). */
export function canViewDocType(user: SessionUser, type: DocType): boolean {
  if (user.role === "ADMIN") return true;
  if (SENSITIVE_DOC_TYPES.includes(type)) return false; // Aadhaar, PAN, cheque etc: admin only
  // Loan attachments (photo / PDF / video / audio added with the application) are staff-only.
  if (user.role === "COLLECTOR") return type === "PHOTO" || type === "PAYMENT_PROOF" || type === "LOAN_ATTACHMENT";
  if (type === "LOAN_ATTACHMENT") return false;
  return type === "PHOTO" || type === "PAYMENT_PROOF" || type === "DISBURSEMENT_PROOF";
}
