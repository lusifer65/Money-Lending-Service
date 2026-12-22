// Backs up the production database + uploaded documents + config (keys) into LoanManager/backups/<date-time>/.
//   npm run prod:backup        (also run daily by the scheduled task)
// Uploaded files are already encrypted; the database dump is checked after writing. Old backups are pruned.
import { appendFileSync, copyFileSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { P, dbParts, loadConfig, pgTool, run, stamp } from "./common.mjs";

const cfg = loadConfig();
const db = dbParts(cfg.DATABASE_URL);
const dir = path.join(P.backups, stamp());
const logFile = path.join(P.logs, "backup.log");
const log = (m) => { const line = `${new Date().toISOString()} ${m}`; console.log(line); appendFileSync(logFile, line + "\n"); };
const pgEnv = { ...process.env, PGPASSWORD: db.password };

mkdirSync(P.backups, { recursive: true });
mkdirSync(dir); // fails if it already exists: never write over an earlier backup
try {
  // 1. Database
  const dump = path.join(dir, "database.dump");
  const r = spawnSync(pgTool("pg_dump"), ["-h", db.host, "-p", db.port, "-U", db.user, "-d", db.db, "-Fc", "--no-owner", "-f", dump], { env: pgEnv, stdio: ["ignore", "inherit", "pipe"] });
  if (r.status !== 0) throw new Error(`pg_dump failed: ${r.stderr?.toString().trim()}`);
  const check = spawnSync(pgTool("pg_restore"), ["--list", dump], { stdio: ["ignore", "pipe", "pipe"] });
  if (check.status !== 0 || !/TABLE DATA public "?AuditLog"?/.test(check.stdout.toString())) throw new Error("Backup check failed: dump is not readable");

  // 2. Documents (encrypted files) and 3. config + certificates (needed to read the data)
  const rc = run("robocopy", [P.uploads, path.join(dir, "uploads"), "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP"], { stdio: "ignore" });
  if (rc >= 8) throw new Error(`Copying documents failed (robocopy code ${rc})`);
  copyFileSync(P.config, path.join(dir, "prod.env"));
  run("robocopy", [P.certs, path.join(dir, "certs"), "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP"], { stdio: "ignore" });
  writeFileSync(path.join(dir, "README.txt"), [
    "Loan Manager backup",
    "database.dump  PostgreSQL dump (restore: npm run prod:restore -- <this folder>)",
    "uploads/       encrypted customer documents",
    "prod.env       keys + settings. PRIVATE. Without these keys the data cannot be read.",
    "certs/         local HTTPS certificates",
  ].join("\r\n"));
  const size = statSync(dump).size;
  log(`✓ Backup ${path.basename(dir)} (database ${(size / 1024).toFixed(0)} KB)`);
} catch (e) {
  log(`✗ Backup FAILED: ${e instanceof Error ? e.message : e}`);
  rmSync(dir, { recursive: true, force: true });
  process.exit(1);
}

// Prune: keep BACKUP_KEEP_DAYS days, and always the newest 7 backups.
const keepDays = Number(cfg.BACKUP_KEEP_DAYS || 30);
const all = readdirSync(P.backups).filter((d) => /^\d{8}-\d{4}(\d{2})?$/.test(d)).sort().reverse();
for (const d of all.slice(7)) {
  const age = (Date.now() - statSync(path.join(P.backups, d)).mtimeMs) / 86_400_000;
  if (age > keepDays) { rmSync(path.join(P.backups, d), { recursive: true, force: true }); log(`  removed old backup ${d}`); }
}
