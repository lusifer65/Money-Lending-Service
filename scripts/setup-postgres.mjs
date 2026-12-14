// One-time local PostgreSQL setup: creates the app role + database named in DATABASE_URL.
// Usage: npm run db:setup   (psql will prompt for the postgres superuser password; it is never stored)
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raw = process.env.DATABASE_URL;
if (!raw?.startsWith("postgres")) {
  console.error("DATABASE_URL in .env must be a postgresql:// URL");
  process.exit(1);
}
const url = new URL(raw);
const appUser = decodeURIComponent(url.username);
const appPw = decodeURIComponent(url.password);
const appDb = url.pathname.slice(1);
if (!appUser || !appPw || !appDb) {
  console.error("DATABASE_URL needs a user, password and database name");
  process.exit(1);
}

function findPsql() {
  if (process.env.PSQL) return process.env.PSQL;
  if (process.platform === "win32") {
    const root = "C:/Program Files/PostgreSQL";
    if (existsSync(root)) {
      const versions = readdirSync(root).filter((v) => existsSync(`${root}/${v}/bin/psql.exe`)).sort((a, b) => Number(b) - Number(a));
      if (versions.length) return `${root}/${versions[0]}/bin/psql.exe`;
    }
  }
  return "psql";
}

const sqlFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "setup-postgres.sql");
const superuser = process.env.PG_SUPERUSER ?? "postgres";
console.log(`Creating role "${appUser}" and database "${appDb}" on ${url.hostname}:${url.port || 5432} as ${superuser}…`);
const r = spawnSync(findPsql(), [
  "-h", url.hostname, "-p", url.port || "5432", "-U", superuser, "-d", "postgres",
  "-v", "ON_ERROR_STOP=1", "-v", `app_user=${appUser}`, "-v", `app_pw=${appPw}`, "-v", `app_db=${appDb}`,
  "-q", "-f", sqlFile,
], { stdio: "inherit" });
if (r.error) { console.error(r.error.message); process.exit(1); }
if (r.status !== 0) process.exit(r.status ?? 1);
console.log("Done. Next: npm run db:deploy && npm run db:seed");
