import "server-only";
import { z } from "zod";
import { prisma } from "../db";
import { audit } from "../audit";
import { customerScope, loanScope } from "../access";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { REPAYABLE_STATUSES, type DocType, type LoanStatus } from "../constants";
import { uploadRequestSchema } from "../validation";
import { saveDocument } from "./documents";
import type { Actor, SessionUser } from "../auth-types";

/** What staff may ask a customer to upload. */
export const REQUESTABLE_DOCS: DocType[] = ["PHOTO", "AADHAAR", "AADHAAR_BACK", "PAN", "CANCELLED_CHEQUE", "OTHER_KYC"];

const select = {
  id: true, kind: true, docType: true, message: true, status: true, createdAt: true, closedAt: true, loanId: true, paymentId: true, documentId: true,
} as const;

async function assertCustomerInScope(user: SessionUser, customerId: string) {
  if (!(await prisma.customer.count({ where: { AND: [{ id: customerId }, customerScope(user)] } }))) throw notFound();
}

/** Staff (admin, or the customer's collector) ask the customer to upload a document or a payment proof. */
export async function createUploadRequest(actor: Actor, input: z.infer<typeof uploadRequestSchema>) {
  if (actor.user.role === "CUSTOMER") throw forbidden();
  await assertCustomerInScope(actor.user, input.customerId);
  let loanId: string | null = null;
  let docType: string | null = null;
  if (input.kind === "PAYMENT_PROOF") {
    if (!input.loanId) throw badRequest("Choose the loan / लोन चुनें");
    const loan = await prisma.loan.findFirst({ where: { AND: [{ id: input.loanId, customerId: input.customerId }, loanScope(actor.user)] }, select: { id: true, status: true } });
    if (!loan) throw notFound();
    if (!REPAYABLE_STATUSES.includes(loan.status as LoanStatus)) throw badRequest("This loan is not taking payments / इस लोन में भुगतान नहीं हो सकता");
    loanId = loan.id;
  } else {
    if (!input.docType || !REQUESTABLE_DOCS.includes(input.docType)) throw badRequest("Choose the document / दस्तावेज़ चुनें");
    docType = input.docType;
  }
  const open = await prisma.uploadRequest.findFirst({ where: { customerId: input.customerId, kind: input.kind, docType, loanId, status: "OPEN" } });
  if (open) throw conflict("Already asked; waiting for the customer / पहले से मांगा गया है");
  return prisma.$transaction(async (tx) => {
    const r = await tx.uploadRequest.create({
      data: { customerId: input.customerId, kind: input.kind, docType, loanId, message: input.message, requestedById: actor.user.id },
    });
    await audit(actor, { action: "UPLOAD_REQUEST_CREATE", entityType: "UploadRequest", entityId: r.id, newValues: { customerId: r.customerId, kind: r.kind, docType, loanId, message: r.message } }, tx);
    return { id: r.id };
  });
}

/** Staff withdraw an open request. */
export async function cancelUploadRequest(actor: Actor, id: string) {
  if (actor.user.role === "CUSTOMER") throw forbidden();
  const r = await prisma.uploadRequest.findUnique({ where: { id } });
  if (!r) throw notFound();
  await assertCustomerInScope(actor.user, r.customerId);
  await prisma.$transaction(async (tx) => {
    const res = await tx.uploadRequest.updateMany({ where: { id, status: "OPEN" }, data: { status: "CANCELLED", closedById: actor.user.id, closedAt: new Date() } });
    if (res.count !== 1) throw conflict("Request is already closed / अनुरोध पहले ही बंद है");
    await audit(actor, { action: "UPLOAD_REQUEST_CANCEL", entityType: "UploadRequest", entityId: id, oldValues: { status: "OPEN" }, newValues: { status: "CANCELLED" } }, tx);
  });
}

/** Staff: all requests for one customer (newest first). Customer: their own open requests. */
export async function listUploadRequests(user: SessionUser, customerId?: string) {
  if (user.role === "CUSTOMER") {
    if (!user.customerId) return [];
    return prisma.uploadRequest.findMany({ where: { customerId: user.customerId, status: "OPEN" }, orderBy: { createdAt: "asc" }, select: { ...select, customerId: true } });
  }
  if (!customerId) throw badRequest("customerId required");
  await assertCustomerInScope(user, customerId);
  return prisma.uploadRequest.findMany({ where: { customerId }, orderBy: { createdAt: "desc" }, take: 30, select: { ...select, customerId: true } });
}

/** Customer: one of their own open requests (404 otherwise). */
export async function getOpenRequestForCustomer(user: SessionUser, id: string) {
  if (user.role !== "CUSTOMER" || !user.customerId) throw forbidden();
  const r = await prisma.uploadRequest.findFirst({ where: { id, customerId: user.customerId, status: "OPEN" }, select: { ...select, customerId: true } });
  if (!r) throw notFound("This request is closed or not found / अनुरोध बंद है या नहीं मिला");
  return r;
}

/** Customer uploads the document they were asked for. Saved privately; the request closes. */
export async function fulfilDocumentRequest(actor: Actor, id: string, file: File | undefined, bothSides: boolean) {
  const r = await getOpenRequestForCustomer(actor.user, id);
  if (r.kind !== "DOCUMENT" || !r.docType) throw badRequest("Wrong request type");
  if (!file) throw badRequest("Choose a file / फ़ाइल चुनें");
  const type = r.docType as DocType;
  return prisma.$transaction(async (tx) => {
    const doc = await saveDocument(actor, file, { type, customerId: r.customerId }, tx);
    if (type === "AADHAAR" && bothSides) await tx.customer.update({ where: { id: r.customerId }, data: { aadhaarBothSides: true } });
    const res = await tx.uploadRequest.updateMany({ where: { id, status: "OPEN" }, data: { status: "DONE", documentId: doc.id, closedById: actor.user.id, closedAt: new Date() } });
    if (res.count !== 1) throw conflict("Already uploaded / पहले ही अपलोड हो गया");
    await audit(actor, { action: "UPLOAD_REQUEST_DONE", entityType: "UploadRequest", entityId: id, oldValues: { status: "OPEN" }, newValues: { status: "DONE", documentId: doc.id, bothSides: type === "AADHAAR" ? bothSides : undefined } }, tx);
    return { id: doc.id };
  });
}
