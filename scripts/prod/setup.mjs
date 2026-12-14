// One-time production setup on this computer (safe to run again: never overwrites existing keys).
//   npm run prod:setup                creates folders, prod.env (fresh keys), the _prod database, HTTPS certificates
//   npm run prod:setup -- --renew-cert   re-issue the server certificate (e.g. after this PC's IP address changed)
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { P, findOpenssl, loadConfig, run } from "./common.mjs";

const renewCert = process.argv.includes("--renew-cert");
for (const d of [path.dirname(P.config), P.uploads, P.certs, P.backups, P.logs]) mkdirSync(d, { recursive: true });

// 1. Config with NEW secrets (production must not share keys with development).
if (!existsSync(P.config)) {
  try { process.loadEnvFile(".env"); } catch { /* no dev .env: DATABASE_URL must be set in the environment */ }
  const dev = process.env.DATABASE_URL;
  if (!dev?.startsWith("postgres")) { console.error("Need the dev DATABASE_URL (in .env) to know the local PostgreSQL user"); process.exit(1); }
  const u = new URL(dev);
  u.pathname = `/${u.pathname.slice(1).replace(/_test$/, "")}_prod`;
  const key = () => randomBytes(32).toString("base64");
  const host = os.hostname().toLowerCase();
  const q = (v) => `"${String(v ?? "").replace(/"/g, "")}"`;
  writeFileSync(P.config, [
    "# Loan Manager production settings. KEEP PRIVATE. Back this file up separately:",
    "# without these keys, encrypted data and backups cannot be read.",
    `DATABASE_URL=${q(u.toString())}`,
    `ENCRYPTION_KEY=${q(key())}`,
    `HMAC_KEY=${q(key())}`,
    `URL_SIGNING_KEY=${q(key())}`,
    `UPLOAD_DIR=${q(P.uploads.replace(/\\/g, "/"))}`,
    "",
    "# Sessions: logged out after 4 hours (and after 4 hours without activity)",
    "SESSION_TTL_MINUTES=240",
    "SESSION_IDLE_MINUTES=240",
    "OVERDUE_GRACE_DAYS=2",
    "",
    `SUPPORT_PHONE=${q(process.env.SUPPORT_PHONE)}`,
    `SUPPORT_EMAIL=${q(process.env.SUPPORT_EMAIL)}`,
    `GRIEVANCE_OFFICER=${q(process.env.GRIEVANCE_OFFICER || "Grievance Officer")}`,
    "",
    "# Local network server",
    "HTTPS_PORT=443",
    "HTTP_PORT=80",
    "# HSTS off: this is a local-network install with its own certificate",
    "HSTS=off",
    `APP_URL=${q(`https://${host}`)}`,
    "",
    "# Optional, needs internet: Google sign-in for customers. Leave empty to keep it off.",
    'GOOGLE_CLIENT_ID=""',
    'GOOGLE_CLIENT_SECRET=""',
    "",
    "# Keep this many days of daily backups",
    "BACKUP_KEEP_DAYS=30",
    "",
  ].join("\n"), { encoding: "utf8", flag: "wx" });
  console.log(`✓ Created ${P.config} with new keys`);
} else {
  console.log(`✓ Config exists (keys kept): ${P.config}`);
}

// 2. Production database (same local PostgreSQL, separate database).
const prodUrl = loadConfig().DATABASE_URL;
const pu = new URL(prodUrl);
const prodDb = pu.pathname.slice(1);
const adminUrl = new URL(prodUrl); adminUrl.pathname = "/postgres";
const sh = process.platform === "win32";
const created = spawnSync("npx", ["prisma", "db", "execute", "--url", adminUrl.toString(), "--stdin"], {
  input: `CREATE DATABASE "${prodDb}" OWNER "${decodeURIComponent(pu.username)}" ENCODING 'UTF8'`, stdio: ["pipe", "ignore", "pipe"], shell: sh,
});
const err = created.stderr?.toString() ?? "";
if (created.status === 0) console.log(`✓ Created database "${prodDb}"`);
else if (/already exists/i.test(err)) console.log(`✓ Database "${prodDb}" exists`);
else { console.error(`Could not create database "${prodDb}":\n${err}`); process.exit(1); }
spawnSync("npx", ["prisma", "db", "execute", "--url", adminUrl.toString(), "--stdin"], { input: `REVOKE ALL ON DATABASE "${prodDb}" FROM PUBLIC`, stdio: ["pipe", "ignore", "ignore"], shell: sh });

// 3. Local HTTPS: our own certificate authority (CA) + a server certificate signed by it.
const openssl = findOpenssl();
const f = (n) => path.join(P.certs, n);
if (!existsSync(f("ca.crt")) || !existsSync(f("ca.key"))) {
  const code = run(openssl, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", "3650",
    "-keyout", f("ca.key"), "-out", f("ca.crt"), "-subj", "/CN=Local Network CA",
    "-addext", "basicConstraints=critical,CA:TRUE", "-addext", "keyUsage=critical,keyCertSign,cRLSign"], { stdio: ["ignore", "ignore", "inherit"] });
  if (code !== 0) process.exit(code);
  console.log("✓ Created local certificate authority (ca.crt)");
}
if (renewCert || !existsSync(f("server.crt"))) {
  const host = os.hostname();
  const ips = new Set(["127.0.0.1"]);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) ips.add(a.address);
  const names = new Set(["localhost", host, host.toLowerCase(), `${host.toLowerCase()}.local`]);
  const san = [...[...names].map((n) => `DNS:${n}`), ...[...ips].map((i) => `IP:${i}`)].join(",");
  writeFileSync(f("server.ext"), `subjectAltName=${san}\nbasicConstraints=CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n`);
  let code = run(openssl, ["req", "-newkey", "rsa:2048", "-nodes", "-sha256", "-keyout", f("server.key"), "-out", f("server.csr"), "-subj", `/CN=${host.toLowerCase()}`], { stdio: ["ignore", "ignore", "inherit"] });
  if (code === 0) code = run(openssl, ["x509", "-req", "-in", f("server.csr"), "-CA", f("ca.crt"), "-CAkey", f("ca.key"), "-CAcreateserial",
    "-out", f("server.crt"), "-days", "825", "-sha256", "-extfile", f("server.ext")], { stdio: ["ignore", "ignore", "inherit"] });
  if (code !== 0) process.exit(code);
  rmSync(f("server.csr"), { force: true });
  console.log(`✓ Server certificate for: ${[...names, ...ips].join(", ")}`);
}

console.log(`
Production home: ${P.home}
Next steps:
  1. npm run prod:deploy        copy + build the app for production
  2. npm run prod:admin         create your admin login (email + password)
  3. npm run prod:start         start the server (https://localhost)
`);
