import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { audit } from "../audit";
import { canViewDocType, customerScope, loanScope } from "../access";
import { KYC_DOC_TYPES, type DocType } from "../constants";
import { badRequest, forbidden, notFound } from "../errors";
import { readUpload, signedFileUrl, storeUpload, verifyFileSignature } from "../storage";
import type { Actor, SessionUser } from "../auth-types";

type Db = Prisma.TransactionClient | typeof prisma;

/** Store a file and create its Document row (inside the caller's transaction if given). */
export async function saveDocument(
  actor: Actor,
  file: File,
  link: { type: DocType; customerId?: string; loanId?: string; paymentId?: string },
  db: Db = prisma,
) {
  const stored = await storeUpload(file, { imagesOnly: link.type === "PHOTO", media: link.type === "LOAN_ATTACHMENT" });
  const doc = await db.document.create({
    data: { ...stored, type: link.type, customerId: link.customerId, loanId: link.loanId, paymentId: link.paymentId, uploadedById: actor.user.id },
  });
  await audit(actor, {
    action: "DOCUMENT_UPLOAD", entityType: "Document", entityId: doc.id,
    newValues: { type: doc.type, customerId: doc.customerId, loanId: doc.loanId, paymentId: doc.paymentId, sha256: doc.sha256, sizeBytes: doc.sizeBytes },
  }, db);
  return doc;
}

/** KYC upload by collector (assigned customers only) or admin. */
export async function uploadKycDocument(actor: Actor, input: { type: DocType; customerId?: string; bothSides?: boolean }, file: File) {
  if (!KYC_DOC_TYPES.includes(input.type)) throw badRequest("Use the payment or disbursement form for this document type");
  if (!input.customerId) throw badRequest("customerId required");
  const owned = await prisma.customer.count({ where: { AND: [{ id: input.customerId }, customerScope(actor.user)] } });
  if (!owned) throw notFound();
  const customerId = input.customerId;
  const doc = await prisma.$transaction(async (tx) => {
    const d = await saveDocument(actor, file, { type: input.type, customerId }, tx);
    if (input.type === "AADHAAR" && input.bothSides !== undefined) {
      await tx.customer.update({ where: { id: customerId }, data: { aadhaarBothSides: input.bothSides } });
      await audit(actor, { action: "CUSTOMER_UPDATE", entityType: "Customer", entityId: customerId, newValues: { aadhaarBothSides: input.bothSides } }, tx);
    }
    return d;
  });
  return { id: doc.id, type: doc.type };
}

async function ownerCustomerId(doc: { customerId: string | null; loanId: string | null; paymentId: string | null }) {
  if (doc.customerId) return doc.customerId;
  if (doc.loanId) return (await prisma.loan.findUnique({ where: { id: doc.loanId }, select: { customerId: true } }))?.customerId ?? null;
  if (doc.paymentId) {
    return (await prisma.payment.findUnique({ where: { id: doc.paymentId }, select: { loan: { select: { customerId: true } } } }))?.loan.customerId ?? null;
  }
  return null;
}

/** Lists documents for a record the user can see. Restricted types come back without a URL. */
export async function listDocuments(user: SessionUser, filter: { customerId?: string; loanId?: string; paymentIds?: string[] }) {
  if (filter.customerId) {
    const ok = await prisma.customer.count({ where: { AND: [{ id: filter.customerId }, customerScope(user)] } });
    if (!ok) throw notFound();
  }
  if (filter.loanId) {
    const ok = await prisma.loan.count({ where: { AND: [{ id: filter.loanId }, loanScope(user)] } });
    if (!ok) throw notFound();
  }
  if (filter.paymentIds?.length) {
    const ok = await prisma.payment.count({ where: { id: { in: filter.paymentIds }, loan: loanScope(user) } });
    if (ok !== filter.paymentIds.length) throw notFound();
  }
  const or: Prisma.DocumentWhereInput[] = [];
  if (filter.customerId) or.push({ customerId: filter.customerId });
  if (filter.loanId) or.push({ loanId: filter.loanId });
  if (filter.paymentIds?.length) or.push({ paymentId: { in: filter.paymentIds } });
  if (!or.length) return [];
  const docs = await prisma.document.findMany({
    // Staff-only loan attachments are not even listed for customers.
    where: { deletedAt: null, OR: or, ...(user.role === "CUSTOMER" ? { type: { not: "LOAN_ATTACHMENT" } } : {}) },
    orderBy: { createdAt: "desc" },
    select: { id: true, type: true, mimeType: true, sizeBytes: true, createdAt: true, paymentId: true, loanId: true, customerId: true },
  });
  return docs.map((d) => {
    const viewable = canViewDocType(user, d.type as DocType);
    return { ...d, viewable, url: viewable ? signedFileUrl(d.id, user.id) : null };
  });
}

/** Used by the file route: signature + ownership + type policy, then audited decrypt. */
export async function openDocument(actor: Actor, docId: string, exp: string | null, sig: string | null) {
  const { user } = actor;
  if (!verifyFileSignature(docId, user.id, exp, sig)) throw forbidden("Link expired / लिंक समाप्त");
  const doc = await prisma.document.findFirst({ where: { id: docId, deletedAt: null } });
  if (!doc) throw notFound();
  if (!canViewDocType(user, doc.type as DocType)) throw forbidden();
  const owner = await ownerCustomerId(doc);
  if (!owner) throw notFound();
  const inScope = await prisma.customer.count({ where: { AND: [{ id: owner }, customerScope(user)] } });
  if (!inScope) throw notFound();
  if (doc.loanId && user.role !== "ADMIN") {
    const ok = await prisma.loan.count({ where: { AND: [{ id: doc.loanId }, loanScope(user)] } });
    if (!ok) throw notFound();
  }
  await audit(actor, { action: "DOCUMENT_VIEW", entityType: "Document", entityId: doc.id, newValues: { type: doc.type } });
  return { bytes: await readUpload(doc.storageKey), mimeType: doc.mimeType };
}

export async function deleteDocument(actor: Actor, docId: string, reason: string) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const doc = await prisma.document.findFirst({ where: { id: docId, deletedAt: null } });
  if (!doc) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.document.update({ where: { id: docId }, data: { deletedAt: new Date() } });
    await audit(actor, { action: "DOCUMENT_DELETE", entityType: "Document", entityId: docId, oldValues: { type: doc.type }, newValues: { reason } }, tx);
  });
}
