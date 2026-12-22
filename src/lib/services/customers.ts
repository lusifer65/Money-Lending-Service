import "server-only";
import { z } from "zod";
import { prisma } from "../db";
import { audit } from "../audit";
import { customerScope } from "../access";
import { decryptString, encryptString, hmac, randomCode } from "../crypto";
import { badRequest, conflict, forbidden, notFound } from "../errors";
import { maskAadhaar, maskAccount, maskPan } from "../mask";
import { customerCreateSchema, customerUpdateSchema } from "../validation";
import { issueSetupCode, SETUP_CODE_TTL_HOURS } from "../setup-code";
import type { Actor, SessionUser } from "../auth-types";
import { rememberOccupation } from "./occupations";
import { saveDocument } from "./documents";

type CreateInput = z.infer<typeof customerCreateSchema>;
type UpdateInput = z.infer<typeof customerUpdateSchema>;

function sensitiveFields(input: { aadhaar?: string; pan?: string; bankAccount?: string }) {
  const out: Record<string, string> = {};
  if (input.aadhaar) {
    out.aadhaarEnc = encryptString(input.aadhaar);
    out.aadhaarLast4 = input.aadhaar.slice(-4);
    out.aadhaarHash = hmac(`aadhaar:${input.aadhaar}`);
  }
  if (input.pan) {
    out.panEnc = encryptString(input.pan);
    out.panLast4 = input.pan.slice(-4);
  }
  if (input.bankAccount) {
    out.bankAccountEnc = encryptString(input.bankAccount);
    out.bankAccountLast4 = input.bankAccount.slice(-4);
  }
  return out;
}

async function assertMobileFree(mobile: string, exceptCustomerId?: string) {
  const [c, u] = await Promise.all([
    prisma.customer.findUnique({ where: { mobile }, select: { id: true } }),
    prisma.user.findUnique({ where: { mobile }, select: { id: true, customerId: true } }),
  ]);
  if ((c && c.id !== exceptCustomerId) || (u && u.customerId !== exceptCustomerId)) {
    throw conflict("Mobile number already registered / यह मोबाइल नंबर पहले से पंजीकृत है");
  }
}

async function assertAadhaarFree(aadhaar: string, exceptCustomerId?: string) {
  const hit = await prisma.customer.findUnique({ where: { aadhaarHash: hmac(`aadhaar:${aadhaar}`) }, select: { id: true } });
  if (hit && hit.id !== exceptCustomerId) {
    throw conflict("This Aadhaar is already linked to another customer (possible duplicate/fraud) / यह आधार पहले से जुड़ा है");
  }
}

/** Photos taken while registering: customer photo, Aadhaar card, cancelled cheque. */
export interface CustomerPhotos { photo?: File; aadhaarPhoto?: File; aadhaarBackPhoto?: File; panPhoto?: File; chequePhoto?: File }

/** Admin needs only name and age; collectors must fill these too. */
const COLLECTOR_REQUIRED = ["mobile", "address", "pincode", "district", "state", "occupation"] as const;

export async function createCustomer(actor: Actor, input: CreateInput, photos: CustomerPhotos = {}) {
  const { user } = actor;
  if (input.kycOptional?.length && user.role !== "ADMIN") throw forbidden("Only admin can make KYC documents optional / केवल एडमिन");
  if (user.role !== "ADMIN" && COLLECTOR_REQUIRED.some((k) => !input[k])) {
    throw badRequest("Mobile, address, pincode, district, state and occupation are required / मोबाइल, पता, पिनकोड, ज़िला, राज्य और व्यवसाय ज़रूरी हैं");
  }
  // Admin may leave the collector empty: the customer then stays with the admin until assigned.
  let collectorId = user.id;
  if (user.role === "ADMIN" && input.collectorId) {
    const col = await prisma.user.findFirst({ where: { id: input.collectorId, role: "COLLECTOR", status: "ACTIVE" } });
    if (!col) throw badRequest("Collector not found or disabled");
    collectorId = col.id;
  }
  if (input.mobile) await assertMobileFree(input.mobile);
  if (input.aadhaar) await assertAadhaarFree(input.aadhaar);

  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.create({
      data: {
        customerNo: `C${randomCode(7)}`,
        name: input.name,
        mobile: input.mobile,
        address: input.address,
        pincode: input.pincode,
        district: input.district,
        state: input.state,
        age: input.age,
        occupation: input.occupation,
        shopName: input.shopName,
        aadhaarBothSides: input.aadhaarBothSides ?? false,
        kycOptional: input.kycOptional ?? [],
        bankIfsc: input.bankIfsc,
        bankName: input.bankName,
        ...sensitiveFields(input),
        collectorId,
        createdById: user.id,
      },
    });
    // Customer login account: no password until the customer sets one with a staff-issued setup code.
    // Without a mobile number there is no login yet; updateCustomer creates it when the number is added.
    if (input.mobile) await tx.user.create({ data: { role: "CUSTOMER", name: input.name, mobile: input.mobile, customerId: customer.id } });
    if (input.occupation) await rememberOccupation(input.occupation, user.id, tx);
    // Encrypted private files + Document rows, in the same transaction as the customer.
    if (photos.photo) await saveDocument(actor, photos.photo, { type: "PHOTO", customerId: customer.id }, tx);
    if (photos.aadhaarPhoto) await saveDocument(actor, photos.aadhaarPhoto, { type: "AADHAAR", customerId: customer.id }, tx);
    if (photos.aadhaarBackPhoto && !input.aadhaarBothSides) await saveDocument(actor, photos.aadhaarBackPhoto, { type: "AADHAAR_BACK", customerId: customer.id }, tx);
    if (photos.panPhoto) await saveDocument(actor, photos.panPhoto, { type: "PAN", customerId: customer.id }, tx);
    if (photos.chequePhoto) await saveDocument(actor, photos.chequePhoto, { type: "CANCELLED_CHEQUE", customerId: customer.id }, tx);
    const { aadhaarEnc: _a, panEnc: _p, bankAccountEnc: _b, aadhaarHash: _h, ...safe } = customer;
    await audit(actor, { action: "CUSTOMER_CREATE", entityType: "Customer", entityId: customer.id, newValues: safe }, tx);
    return { id: customer.id, customerNo: customer.customerNo };
  });
}

export async function listCustomers(user: SessionUser, q?: string) {
  const search = q?.trim().slice(0, 50);
  return prisma.customer.findMany({
    where: {
      AND: [
        customerScope(user),
        search ? { OR: [{ name: { contains: search, mode: "insensitive" } }, { mobile: { contains: search } }, { customerNo: { contains: search.toUpperCase() } }] } : {},
      ],
    },
    select: {
      id: true, customerNo: true, name: true, mobile: true, address: true, occupation: true, createdAt: true,
      collector: { select: { id: true, name: true } },
      loans: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, loanNo: true, status: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
}

/** Returns a role-shaped view: collectors get only what they need for collection work. */
export async function getCustomer(user: SessionUser, id: string) {
  const c = await prisma.customer.findFirst({
    where: { AND: [{ id }, customerScope(user)] },
    include: { collector: { select: { id: true, name: true, mobile: true } } },
  });
  if (!c) throw notFound();
  const base = {
    id: c.id, customerNo: c.customerNo, name: c.name, mobile: c.mobile, address: c.address,
    pincode: c.pincode, district: c.district, state: c.state, aadhaarBothSides: c.aadhaarBothSides, kycOptional: c.kycOptional,
    age: c.age, occupation: c.occupation, shopName: c.shopName, createdAt: c.createdAt,
    collector: { id: c.collector.id, name: c.collector.name },
    kyc: { hasAadhaar: !!c.aadhaarEnc, hasPan: !!c.panEnc, hasBank: !!c.bankAccountEnc },
  };
  if (user.role === "COLLECTOR") return { ...base, role: "COLLECTOR" as const };
  return {
    ...base,
    role: user.role,
    collectorMobile: user.role === "CUSTOMER" ? c.collector.mobile : undefined,
    nomineeName: c.nomineeName,
    nomineeRelation: c.nomineeRelation,
    bankAccountMasked: maskAccount(c.bankAccountLast4),
    bankIfsc: c.bankIfsc,
    bankName: c.bankName,
    aadhaarMasked: maskAadhaar(c.aadhaarLast4),
    panMasked: maskPan(c.panLast4),
  };
}

export async function updateCustomer(actor: Actor, id: string, input: UpdateInput) {
  const { user } = actor;
  const existing = await prisma.customer.findFirst({ where: { AND: [{ id }, customerScope(user)] } });
  if (!existing) throw notFound();

  if (user.role === "COLLECTOR") {
    // Collectors may correct contact details and add missing KYC numbers, nothing else.
    if (input.kycOptional !== undefined) throw forbidden("Only admin can make KYC documents optional");
    const allowed = ["address", "pincode", "district", "state", "occupation", "shopName", "aadhaarBothSides", "aadhaar", "pan", "bankAccount", "bankIfsc", "bankName"];
    for (const k of Object.keys(input)) if (input[k as keyof UpdateInput] !== undefined && !allowed.includes(k)) throw forbidden(`Collectors cannot change ${k}`);
    if (input.aadhaar && existing.aadhaarEnc) throw forbidden("Aadhaar already recorded; ask admin to change it");
    if (input.pan && existing.panEnc) throw forbidden("PAN already recorded; ask admin to change it");
    if (input.bankAccount && existing.bankAccountEnc) throw forbidden("Bank account already recorded; ask admin to change it");
  }
  if (input.mobile && input.mobile !== existing.mobile) await assertMobileFree(input.mobile, id);
  if (input.aadhaar) await assertAadhaarFree(input.aadhaar, id);

  const { aadhaar, pan, bankAccount, ...plain } = input;
  const data = { ...plain, ...sensitiveFields({ aadhaar, pan, bankAccount }) };

  return prisma.$transaction(async (tx) => {
    const updated = await tx.customer.update({ where: { id }, data });
    if (input.occupation) await rememberOccupation(input.occupation, user.id, tx);
    if (input.mobile || input.name) {
      await tx.user.updateMany({ where: { customerId: id }, data: { ...(input.mobile ? { mobile: input.mobile } : {}), ...(input.name ? { name: input.name } : {}) } });
      if (input.mobile && !(await tx.user.findUnique({ where: { customerId: id }, select: { id: true } }))) {
        await tx.user.create({ data: { role: "CUSTOMER", name: updated.name, mobile: input.mobile, customerId: id } });
      }
      if (input.mobile) await tx.session.deleteMany({ where: { user: { customerId: id } } });
    }
    const changedOld: Record<string, unknown> = {};
    for (const k of Object.keys(data)) changedOld[k] = (existing as Record<string, unknown>)[k];
    await audit(actor, { action: "CUSTOMER_UPDATE", entityType: "Customer", entityId: id, oldValues: changedOld, newValues: data }, tx);
    return { id: updated.id };
  });
}

const REVEALABLE = { aadhaar: "aadhaarEnc", pan: "panEnc", bankAccount: "bankAccountEnc" } as const;
export type RevealField = keyof typeof REVEALABLE;

/** Admin-only, audited decryption of a sensitive value. */
export async function revealSensitive(actor: Actor, id: string, field: RevealField, reason: string) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const c = await prisma.customer.findUnique({ where: { id }, select: { aadhaarEnc: true, panEnc: true, bankAccountEnc: true } });
  if (!c) throw notFound();
  const enc = c[REVEALABLE[field]];
  if (!enc) throw notFound("Not recorded / दर्ज नहीं");
  await audit(actor, { action: "SENSITIVE_REVEAL", entityType: "Customer", entityId: id, newValues: { field, reason } });
  return decryptString(enc);
}

export async function assignCollector(actor: Actor, customerId: string, collectorId: string) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const [c, col] = await Promise.all([
    prisma.customer.findUnique({ where: { id: customerId } }),
    prisma.user.findFirst({ where: { id: collectorId, role: "COLLECTOR", status: "ACTIVE" } }),
  ]);
  if (!c) throw notFound();
  if (!col) throw badRequest("Collector not found or disabled");
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({ where: { id: customerId }, data: { collectorId } });
    await tx.loan.updateMany({ where: { customerId }, data: { collectorId } });
    await audit(actor, { action: "CUSTOMER_REASSIGN", entityType: "Customer", entityId: customerId, oldValues: { collectorId: c.collectorId }, newValues: { collectorId } }, tx);
  });
}

/** Whether the customer can log in to the app yet (no password data is ever returned). */
export async function customerLoginStatus(user: SessionUser, customerId: string) {
  if (user.role === "CUSTOMER") throw forbidden();
  const c = await prisma.customer.findFirst({ where: { AND: [{ id: customerId }, customerScope(user)] }, select: { login: { select: { passwordHash: true, googleSub: true, lastLoginAt: true, lockedUntil: true, status: true } } } });
  if (!c) throw notFound();
  if (!c.login) return { exists: false, hasPassword: false, googleLinked: false, lastLoginAt: null, locked: false, active: true };
  return {
    exists: true,
    hasPassword: !!c.login.passwordHash,
    googleLinked: !!c.login.googleSub,
    lastLoginAt: c.login.lastLoginAt,
    locked: !!c.login.lockedUntil && c.login.lockedUntil > new Date(),
    active: c.login.status === "ACTIVE",
  };
}

/**
 * Staff issue a one-time code that the customer uses to create (or reset) their own password.
 * The code is shown once to the staff member to hand over in person; only its HMAC is stored.
 */
export async function issueCustomerSetupCode(actor: Actor, customerId: string) {
  if (actor.user.role === "CUSTOMER") throw forbidden();
  const c = await prisma.customer.findFirst({ where: { AND: [{ id: customerId }, customerScope(actor.user)] }, select: { id: true, login: { select: { id: true, mobile: true, status: true } } } });
  if (!c) throw notFound();
  if (!c.login) throw badRequest("Add the customer's mobile number first / पहले ग्राहक का मोबाइल नंबर जोड़ें");
  if (c.login.status !== "ACTIVE") throw badRequest("Customer login is disabled / ग्राहक लॉगिन बंद है");
  const { code, expiresAt } = await issueSetupCode(c.login);
  await audit(actor, { action: "CUSTOMER_LOGIN_SETUP_ISSUED", entityType: "Customer", entityId: c.id, newValues: { expiresAt, validHours: SETUP_CODE_TTL_HOURS } });
  return { code, expiresAt };
}

/** Admin makes a required KYC document optional (or required again) for one customer. Audited. */
export async function setKycOptional(actor: Actor, customerId: string, type: "PHOTO" | "AADHAAR" | "AADHAAR_BACK", optional: boolean) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const c = await prisma.customer.findUnique({ where: { id: customerId }, select: { kycOptional: true } });
  if (!c) throw notFound();
  const next = optional ? [...new Set([...c.kycOptional, type])] : c.kycOptional.filter((t) => t !== type);
  await prisma.$transaction(async (tx) => {
    await tx.customer.update({ where: { id: customerId }, data: { kycOptional: next } });
    await audit(actor, { action: "CUSTOMER_KYC_OPTIONAL", entityType: "Customer", entityId: customerId, oldValues: { kycOptional: c.kycOptional }, newValues: { kycOptional: next } }, tx);
  });
  return { kycOptional: next };
}
