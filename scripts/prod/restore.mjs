// Restores a backup made by prod:backup.
//   npm run prod:restore -- <backup folder>                      replaces the PRODUCTION data (asks to confirm)
//   npm run prod:restore -- <backup folder> --check-only          restores into a scratch database to prove the backup works, then drops it
// The server must be stopped for a real restore. A safety backup of the current data is taken first.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import readline from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { P, dbParts, loadConfig, pgTool, portInUse, run } from "./common.mjs";

const cfg = loadConfig();
const args = process.argv.slice(2);
const checkOnly = args.includes("--check-only");
const folder = args.find((a) => !a.startsWith("--"));
const dir = folder && (existsSync(folder) ? path.resolve(folder) : path.join(P.backups, folder));
if (!dir || !existsSync(path.join(dir, "database.dump"))) { console.error("Usage: npm run prod:restore -- <backup folder> [--check-only]"); process.exit(1); }

const db = dbParts(cfg.DATABASE_URL);
const pgEnv = { ...process.env, PGPASSWORD: db.password };
const conn = (name) => ["-h", db.host, "-p", db.port, "-U", db.user, "-d", name];
const psql = (name, sql) => spawnSync(pgTool("psql"), [...conn(name), "-v", "ON_ERROR_STOP=1", "-q", "-c", sql], { env: pgEnv, stdio: ["ignore", "pipe", "pipe"] });

// The backup's keys must match the running config, or the restored data can't be decrypted.
const keyOf = (text, k) => text.match(new RegExp(`^${k}="?([^"\\r\\n]*)`, "m"))?.[1];
const backupEnv = existsSync(path.join(dir, "prod.env")) ? readFileSync(path.join(dir, "prod.env"), "utf8") : "";
if (backupEnv && keyOf(backupEnv, "ENCRYPTION_KEY") !== cfg.ENCRYPTION_KEY) {
  console.error("This backup was made with different keys than the current prod.env. Put the backup's prod.env in place first.");
  process.exit(1);
}

if (checkOnly) {
  const scratch = `${db.db}_restorecheck`;
  psql("postgres", `DROP DATABASE IF EXISTS "${scratch}"`);
  if (psql("postgres", `CREATE DATABASE "${scratch}"`).status !== 0) { console.error("Could not create scratch database"); process.exit(1); }
  try {
    const r = spawnSync(pgTool("pg_restore"), [...conn(scratch), "--no-owner", "--exit-on-error", path.join(dir, "database.dump")], { env: pgEnv, stdio: ["ignore", "inherit", "pipe"] });
    if (r.status !== 0) throw new Error(r.stderr.toString());
    const q = spawnSync(pgTool("psql"), [...conn(scratch), "-At", "-c", 'select (select count(*) from "User")||\' users, \'||(select count(*) from "Customer")||\' customers, \'||(select count(*) from "Loan")||\' loans, \'||(select count(*) from "AuditLog")||\' audit entries\''], { env: pgEnv, stdio: ["ignore", "pipe", "pipe"] });
    console.log(`✓ Backup restores cleanly: ${q.stdout.toString().trim()}`);
  } catch (e) {
    console.error(`✗ Restore check failed: ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  } finally {
    psql("postgres", `DROP DATABASE IF EXISTS "${scratch}"`);
  }
  process.exit();
}

if (await portInUse(cfg.HTTPS_PORT || 443)) { console.error("Stop the server first: npm run prod:stop"); process.exit(1); }
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const answer = await new Promise((r) => rl.question(`This REPLACES all current production data with backup ${path.basename(dir)}.\nType RESTORE to continue: `, (a) => { rl.close(); r(a.trim()); }));
if (answer !== "RESTORE") { console.log("Cancelled."); process.exit(0); }

console.log("Taking a safety backup of the current data first …");
if (run(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), "backup.mjs")]) !== 0) { console.error("Safety backup failed; nothing changed."); process.exit(1); }

const wipe = psql(db.db, "DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
if (wipe.status !== 0) { console.error(wipe.stderr.toString()); process.exit(1); }
const r = spawnSync(pgTool("pg_restore"), [...conn(db.db), "--no-owner", "--exit-on-error", path.join(dir, "database.dump")], { env: pgEnv, stdio: "inherit" });
if (r.status !== 0) { console.error("✗ Database restore failed. Restore the safety backup the same way."); process.exit(1); }
const rc = run("robocopy", [path.join(dir, "uploads"), P.uploads, "/MIR", "/NFL", "/NDL", "/NJH", "/NJS", "/NP"], { stdio: "ignore" });
if (rc >= 8) { console.error("✗ Copying documents failed"); process.exit(1); }
console.log("✓ Restored. Start the server: npm run prod:start");
