// Shared helpers for the self-hosted production setup (no online services).
// Everything production lives OUTSIDE the project folder, in LOAN_MANAGER_HOME (default: ~/LoanManager):
//   config/prod.env   secrets + settings (never commit, back it up: without its keys backups can't be read)
//   app/              deployed copy of the app (npm run prod:deploy)
//   data/uploads/     encrypted customer documents
//   certs/            local HTTPS certificate authority + server certificate
//   backups/          daily database + documents backups
//   logs/             server and backup logs
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { parseEnv } from "node:util";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

export const HOME = path.resolve(process.env.LOAN_MANAGER_HOME || path.join(os.homedir(), "LoanManager"));
export const P = {
  home: HOME,
  config: path.join(HOME, "config", "prod.env"),
  app: path.join(HOME, "app"),
  uploads: path.join(HOME, "data", "uploads"),
  certs: path.join(HOME, "certs"),
  backups: path.join(HOME, "backups"),
  logs: path.join(HOME, "logs"),
  pid: path.join(HOME, "logs", "server.pid"),
};

export function loadConfig() {
  if (!existsSync(P.config)) {
    console.error(`No production config at ${P.config}. Run: npm run prod:setup`);
    process.exit(1);
  }
  // Parse the file directly: production values must win over anything already in the environment.
  const cfg = parseEnv(readFileSync(P.config, "utf8"));
  if (!cfg.DATABASE_URL?.includes("_prod")) {
    console.error("Refusing: DATABASE_URL in prod.env must point at a *_prod database");
    process.exit(1);
  }
  return cfg;
}

/** Env for child processes: production config, never the dev .env. */
export const prodEnv = (cfg) => ({ ...process.env, ...cfg, NODE_ENV: "production" });

export function pgTool(name) {
  if (process.platform === "win32") {
    const root = "C:/Program Files/PostgreSQL";
    if (existsSync(root)) {
      const v = readdirSync(root).filter((d) => existsSync(`${root}/${d}/bin/${name}.exe`)).sort((a, b) => Number(b) - Number(a));
      if (v.length) return `${root}/${v[0]}/bin/${name}.exe`;
    }
  }
  return name;
}

export function findOpenssl() {
  const candidates = ["C:/Program Files/Git/mingw64/bin/openssl.exe", "C:/Program Files/Git/usr/bin/openssl.exe"];
  for (const c of candidates) if (existsSync(c)) return c;
  return "openssl";
}

export function dbParts(url) {
  const u = new URL(url);
  return { host: u.hostname, port: u.port || "5432", user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), db: u.pathname.slice(1) };
}

export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: "inherit", ...opts });
  if (r.error) throw r.error;
  return r.status ?? 1;
}

/** Date-time folder name, to the second, so two backups in one minute never share a folder. */
export const stamp = () => new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");

export async function portInUse(port) {
  const net = await import("node:net");
  return new Promise((resolve) => {
    const s = net.createConnection({ port: Number(port), host: "127.0.0.1" });
    s.once("connect", () => { s.end(); resolve(true); });
    s.once("error", () => resolve(false));
  });
}
