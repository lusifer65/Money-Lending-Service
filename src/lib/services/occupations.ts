import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { audit } from "../audit";
import { forbidden, notFound } from "../errors";
import type { Actor } from "../auth-types";

const keyOf = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

// The starting list is inserted by a migration (20261215180000_occupation_defaults).
export async function listOccupations() {
  return prisma.occupation.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
}

/** Saves a typed occupation to the shared list if it is new (called when a customer is saved). */
export async function rememberOccupation(name: string, userId: string, db: Prisma.TransactionClient) {
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 2) return;
  await db.occupation.upsert({ where: { nameKey: keyOf(clean) }, create: { name: clean, nameKey: keyOf(clean), createdById: userId }, update: {} });
}

/** Admin removes an option from the list. Customers already saved keep their value. */
export async function deleteOccupation(actor: Actor, id: string) {
  if (actor.user.role !== "ADMIN") throw forbidden();
  const row = await prisma.occupation.findUnique({ where: { id } });
  if (!row) throw notFound();
  await prisma.$transaction(async (tx) => {
    await tx.occupation.delete({ where: { id } });
    await audit(actor, { action: "OCCUPATION_DELETE", entityType: "Occupation", entityId: id, oldValues: { name: row.name } }, tx);
  });
  return { ok: true };
}
