// Data health check: read-only. Reports anything inconsistent or missing; changes nothing.
//   npm run db:check            (dev database, from .env)
// Exit code 1 if a problem is found.
import { existsSync } from "node:fs";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { verifyAuditChain } from "../src/lib/audit";

const problems: string[] = [];
const ok = (m: string) => console.log(`  ✓ ${m}`);
const bad = (m: string) => { problems.push(m); console.log(`  ✗ ${m}`); };

async function main() {
  const [{ db }] = await prisma.$queryRawUnsafe<{ db: string }[]>("select current_database() as db");
  console.log(`Checking database "${db}"\n`);

  // 1. Audit log hash chain
  const broken = await verifyAuditChain();
  if (broken === null) ok(`audit log chain intact (${await prisma.auditLog.count()} entries)`);
  else bad(`audit log chain broken at entry #${broken}`);

  // 2. Every document row has its encrypted file on disk
  const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? "./storage/uploads");
  const docs = await prisma.document.findMany({ where: { deletedAt: null }, select: { id: true, storageKey: true, type: true } });
  const missing = docs.filter((d) => !existsSync(path.join(uploadDir, d.storageKey)));
  if (missing.length === 0) ok(`all ${docs.length} document files present`);
  else missing.forEach((d) => bad(`document ${d.id} (${d.type}) has no file on disk`));

  // 3. No loan has been paid more than its total payable
  const loans = await prisma.loan.findMany({
    where: { totalPayablePaise: { not: null } },
    select: { id: true, loanNo: true, status: true, totalPayablePaise: true, payments: { where: { status: "CONFIRMED" }, select: { amountPaise: true } } },
  });
  let loanIssues = 0;
  for (const l of loans) {
    const paid = l.payments.reduce((s, p) => s + p.amountPaise, 0);
    const total = l.totalPayablePaise ?? 0;
    if (paid > total) { loanIssues++; bad(`loan ${l.loanNo}: paid ${paid / 100} is more than total ${total / 100}`); }
    if (l.status === "CLOSED" && paid < total) { loanIssues++; bad(`loan ${l.loanNo}: CLOSED but ₹${(total - paid) / 100} still due`); }
    if (["ACTIVE", "OVERDUE", "DISBURSED"].includes(l.status) && total > 0 && paid >= total) { loanIssues++; bad(`loan ${l.loanNo}: fully paid but still ${l.status}`); }
  }
  if (loanIssues === 0) ok(`${loans.length} loans: paid amounts and statuses agree`);

  // 4. No collector handed over more cash than they collected
  const collectors = await prisma.user.findMany({ where: { role: "COLLECTOR" }, select: { id: true, name: true } });
  let cashIssues = 0;
  for (const c of collectors) {
    const [got, given] = await Promise.all([
      prisma.payment.aggregate({ where: { collectedById: c.id, status: "CONFIRMED", method: "CASH", source: "COLLECTOR" }, _sum: { amountPaise: true } }),
      prisma.cashHandover.aggregate({ where: { collectorId: c.id }, _sum: { amountPaise: true } }),
    ]);
    if ((given._sum.amountPaise ?? 0) > (got._sum.amountPaise ?? 0)) { cashIssues++; bad(`collector ${c.name}: handed over more cash than collected`); }
  }
  if (cashIssues === 0) ok(`${collectors.length} collectors: cash handovers within cash collected`);

  // 5. Money guards are installed in the database
  const triggers = (await prisma.$queryRawUnsafe<{ tgname: string }[]>(`select tgname from pg_trigger where not tgisinternal`)).map((t) => t.tgname);
  for (const t of ["audit_log_no_update_delete", "payment_no_delete", "cash_handover_no_update_delete"]) {
    if (triggers.includes(t)) ok(`protection "${t}" is on`); else bad(`protection "${t}" is missing (run npm run db:deploy)`);
  }

  console.log(problems.length === 0 ? "\nAll checks passed." : `\n${problems.length} problem(s) found.`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}

main().finally(() => prisma.$disconnect());
