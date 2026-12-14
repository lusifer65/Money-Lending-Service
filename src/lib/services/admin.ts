import "server-only";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { audit } from "../audit";
import { conflict, forbidden, notFound } from "../errors";
import { collectorCreateSchema, collectorUpdateSchema, companyAccountSchema } from "../validation";
import type { Actor } from "../auth-types";

const BCRYPT_COST = 12;
const assertAdmin = (a: Actor) => { if (a.user.role !== "ADMIN") throw forbidden(); };

// ---------- Collectors ----------
export async function listCollectors() {
  return prisma.user.findMany({
    where: { role: "COLLECTOR" },
    select: { id: true, name: true, mobile: true, email: true, status: true, lastLoginAt: true, createdAt: true, _count: { select: { assignedCustomers: true } } },
    orderBy: { createdAt: "desc" },
  });
}

export async function createCollector(actor: Actor, input: z.infer<typeof collectorCreateSchema>) {
  assertAdmin(actor);
  if (await prisma.user.findUnique({ where: { mobile: input.mobile } })) throw conflict("Mobile already in use");
  if (input.email && (await prisma.user.findUnique({ where: { email: input.email } }))) throw conflict("Email already in use");
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  return prisma.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { role: "COLLECTOR", name: input.name, mobile: input.mobile, email: input.email, passwordHash } });
    await audit(actor, { action: "COLLECTOR_CREATE", entityType: "User", entityId: u.id, newValues: { name: u.name, mobile: u.mobile, email: u.email } }, tx);
    return { id: u.id };
  });
}

export async function updateCollector(actor: Actor, id: string, input: z.infer<typeof collectorUpdateSchema>) {
  assertAdmin(actor);
  const u = await prisma.user.findFirst({ where: { id, role: "COLLECTOR" } });
  if (!u) throw notFound();
  if (input.mobile && input.mobile !== u.mobile && (await prisma.user.findUnique({ where: { mobile: input.mobile } }))) throw conflict("Mobile already in use");
  const data: Prisma.UserUpdateInput = { name: input.name, mobile: input.mobile, email: input.email, status: input.status };
  if (input.password) Object.assign(data, { passwordHash: await bcrypt.hash(input.password, BCRYPT_COST), failedLogins: 0, lockedUntil: null });
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data });
    // Disabling or resetting a password immediately signs the collector out everywhere.
    if (input.status === "DISABLED" || input.password) await tx.session.deleteMany({ where: { userId: id } });
    await audit(actor, {
      action: input.status === "DISABLED" ? "COLLECTOR_DISABLE" : input.status === "ACTIVE" && u.status !== "ACTIVE" ? "COLLECTOR_ENABLE" : "COLLECTOR_UPDATE",
      entityType: "User", entityId: id,
      oldValues: { name: u.name, mobile: u.mobile, email: u.email, status: u.status },
      newValues: { name: input.name, mobile: input.mobile, email: input.email, status: input.status, passwordReset: !!input.password },
    }, tx);
  });
}

// ---------- Company accounts (the only accounts allowed for disbursal / collection) ----------
export const listCompanyAccounts = (activeOnly = false) =>
  prisma.companyAccount.findMany({ where: activeOnly ? { active: true } : {}, orderBy: { createdAt: "asc" } });

export async function createCompanyAccount(actor: Actor, input: z.infer<typeof companyAccountSchema>) {
  assertAdmin(actor);
  return prisma.$transaction(async (tx) => {
    const a = await tx.companyAccount.create({ data: input });
    await audit(actor, { action: "COMPANY_ACCOUNT_CREATE", entityType: "CompanyAccount", entityId: a.id, newValues: input }, tx);
    return { id: a.id };
  });
}

export async function setCompanyAccountActive(actor: Actor, id: string, active: boolean) {
  assertAdmin(actor);
  const a = await prisma.companyAccount.findUnique({ where: { id } });
  if (!a) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.companyAccount.update({ where: { id }, data: { active } });
    await audit(actor, { action: "COMPANY_ACCOUNT_UPDATE", entityType: "CompanyAccount", entityId: id, oldValues: { active: a.active }, newValues: { active } }, tx);
  });
}

// ---------- Grievances ----------
export async function createGrievance(actor: Actor, input: { subject: string; message: string }) {
  if (actor.user.role !== "CUSTOMER" || !actor.user.customerId) throw forbidden();
  return prisma.$transaction(async (tx) => {
    const g = await tx.grievance.create({ data: { ...input, customerId: actor.user.customerId! } });
    await audit(actor, { action: "GRIEVANCE_CREATE", entityType: "Grievance", entityId: g.id, newValues: { subject: input.subject } }, tx);
    return { id: g.id };
  });
}

export async function listGrievances(actor: Actor) {
  const where = actor.user.role === "ADMIN" ? {} : { customerId: actor.user.customerId ?? "__none__" };
  return prisma.grievance.findMany({ where, include: { customer: { select: { name: true, customerNo: true } } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 200 });
}

export async function resolveGrievance(actor: Actor, id: string, response: string) {
  assertAdmin(actor);
  const g = await prisma.grievance.findUnique({ where: { id } });
  if (!g) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.grievance.update({ where: { id }, data: { status: "RESOLVED", response, resolvedById: actor.user.id, resolvedAt: new Date() } });
    await audit(actor, { action: "GRIEVANCE_RESOLVE", entityType: "Grievance", entityId: id, oldValues: { status: g.status }, newValues: { status: "RESOLVED", response } }, tx);
  });
}

// ---------- Audit log viewer ----------
export async function listAudit(filter: { entityType?: string; action?: string; actorId?: string; entityId?: string; page?: number }) {
  const take = 50;
  const page = Math.max(1, filter.page ?? 1);
  const where: Prisma.AuditLogWhereInput = {
    entityType: filter.entityType || undefined, action: filter.action || undefined,
    actorId: filter.actorId || undefined, entityId: filter.entityId || undefined,
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { seq: "desc" }, take, skip: (page - 1) * take }),
    prisma.auditLog.count({ where }),
  ]);
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter(Boolean))] as string[];
  const actors = await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true } });
  const names = Object.fromEntries(actors.map((a) => [a.id, a.name]));
  return { rows: rows.map((r) => ({ ...r, actorName: r.actorId ? names[r.actorId] ?? "?" : "System" })), total, page, pages: Math.ceil(total / take) };
}
