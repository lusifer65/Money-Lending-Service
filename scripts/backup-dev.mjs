// Backs up the DEV database + uploaded documents into ./backups/<date-time>/ (git-ignored).
//   npm run db:backup
// The files only make sense with the keys in .env, so keep .env safe too. Keeps the newest 10 backups.
// (Production has its own daily backup: npm run prod:backup.)
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { dbParts, pgTool, stamp } from "./prod/common.mjs";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL missing (.env)"); process.exit(1); }
const db = dbParts(url);
if (db.db.endsWith("_prod")) { console.error("Refusing: this is the dev backup; use npm run prod:backup"); process.exit(1); }

const root = path.resolve("backups");
const dir = path.join(root, `dev-${stamp()}`);
mkdirSync(dir, { recursive: true });
const pgEnv = { ...process.env, PGPASSWORD: db.password };
try {
  const dump = path.join(dir, "database.dump");
  const r = spawnSync(pgTool("pg_dump"), ["-h", db.host, "-p", db.port, "-U", db.user, "-d", db.db, "-Fc", "--no-owner", "-f", dump], { env: pgEnv, stdio: ["ignore", "inherit", "pipe"] });
  if (r.status !== 0) throw new Error(`pg_dump failed: ${r.stderr?.toString().trim()}`);
  const check = spawnSync(pgTool("pg_restore"), ["--list", dump], { stdio: ["ignore", "pipe", "pipe"] });
  if (check.status !== 0 || !/TABLE DATA public "?Payment"?/.test(check.stdout.toString())) throw new Error("Backup check failed: dump is not readable");
  const uploads = path.resolve(process.env.UPLOAD_DIR ?? "./storage/uploads");
  if (existsSync(uploads)) cpSync(uploads, path.join(dir, "uploads"), { recursive: true });
  console.log(`✓ Backup saved: ${dir} (database ${(statSync(dump).size / 1024).toFixed(0)} KB)`);
  console.log(`  Restore: pg_restore --clean --if-exists --no-owner -d ${db.db} "${dump}"  (and copy uploads back)`);
} catch (e) {
  rmSync(dir, { recursive: true, force: true });
  console.error(`✗ Backup FAILED: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
const old = readdirSync(root).filter((d) => d.startsWith("dev-")).sort().slice(0, -10);
for (const d of old) rmSync(path.join(root, d), { recursive: true, force: true });
