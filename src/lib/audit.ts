import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./db";
import { sha256 } from "./crypto";
import type { Actor } from "./auth-types";

type Db = PrismaClient | Prisma.TransactionClient;

const SENSITIVE = /aadhaar|^pan$|^panNumber$|bankAccount|password|^pin$|^code$|otp|token|codeHash|Enc$/i;

/** Remove sensitive values before they reach the audit trail. */
export function redact(value: unknown): unknown {
  if (value == null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(redact);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (/last4$/i.test(k)) out[k] = v; // masked tail is safe
    else if (SENSITIVE.test(k)) out[k] = v == null ? v : "[REDACTED]";
    else out[k] = redact(v);
  }
  return out;
}

export interface AuditInput {
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
}

/**
 * Append an immutable, hash-chained audit entry. Pass the transaction client so the
 * entry commits atomically with the change it describes.
 */
export async function audit(actor: Actor | null, input: AuditInput, db: Db = prisma) {
  // Outside a transaction, open one so the chain lock below is held until commit.
  if (db === prisma) return prisma.$transaction((tx) => appendAudit(actor, input, tx));
  return appendAudit(actor, input, db);
}

// Arbitrary constant key for the transaction-scoped advisory lock that serialises audit appends.
const AUDIT_LOCK_KEY = 7_340_213;

async function appendAudit(actor: Actor | null, input: AuditInput, db: Db) {
  // Serialise appends so two concurrent transactions can never read the same "last" row
  // (which would fork the hash chain or collide on seq). Released at commit/rollback.
  await db.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_LOCK_KEY})`;
  const last = await db.auditLog.findFirst({ orderBy: { seq: "desc" }, select: { seq: true, hash: true } });
  const seq = (last?.seq ?? 0) + 1;
  const prevHash = last?.hash ?? "GENESIS";
  const record = {
    seq,
    actorId: actor?.user?.id ?? null,
    actorRole: actor?.user?.role ?? "SYSTEM",
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    oldValues: input.oldValues === undefined ? null : JSON.stringify(redact(input.oldValues)),
    newValues: input.newValues === undefined ? null : JSON.stringify(redact(input.newValues)),
    ip: actor?.ip ?? null,
    userAgent: actor?.ua?.slice(0, 300) ?? null,
    createdAt: new Date(),
  };
  const hash = sha256(prevHash + JSON.stringify({ ...record, createdAt: record.createdAt.toISOString() }));
  return db.auditLog.create({ data: { ...record, prevHash, hash } });
}

/** Re-compute the hash chain; returns the first broken sequence number, or null if intact. */
export async function verifyAuditChain(): Promise<number | null> {
  const rows = await prisma.auditLog.findMany({ orderBy: { seq: "asc" } });
  let prev = "GENESIS";
  for (const r of rows) {
    const { id: _id, hash, prevHash, ...rest } = r;
    const expected = sha256(prev + JSON.stringify({ ...rest, createdAt: rest.createdAt.toISOString() }));
    if (prevHash !== prev || hash !== expected) return r.seq;
    prev = hash;
  }
  return null;
}
