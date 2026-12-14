// Runs a command against the separate e2e test database (<dbname>_test), never the dev database.
//   node scripts/with-test-db.mjs --reset          recreate test DB: schema, migrations, seed
//   node scripts/with-test-db.mjs <cmd> [args...]  run a command with DATABASE_URL = test DB
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// Load .env here rather than with --env-file: Next copies execArgv into NODE_OPTIONS, where that flag is not allowed.
try { process.loadEnvFile(".env"); } catch { /* fall back to the existing environment */ }
const main = process.env.DATABASE_URL;
if (!main?.startsWith("postgres")) { console.error("DATABASE_URL must be a postgresql:// URL"); process.exit(1); }
const url = new URL(main);
const devDb = url.pathname.slice(1);
const testDb = devDb.endsWith("_test") ? devDb : `${devDb}_test`;
url.pathname = `/${testDb}`;
const testUrl = url.toString();
if (!testDb.endsWith("_test") || testUrl === main) { console.error("Refusing: test database must differ and end with _test"); process.exit(1); }

const env = { ...process.env, DATABASE_URL: testUrl };
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32", env, ...opts });

const args = process.argv.slice(2);
if (args[0] === "--reset") {
  console.log(`Recreating test database "${testDb}"…`);
  // Create the database if missing (ignore "already exists"), then wipe its schema.
  spawnSync("npx", ["prisma", "db", "execute", "--url", main, "--stdin"], {
    input: `CREATE DATABASE "${testDb}"`, stdio: ["pipe", "ignore", "ignore"], shell: process.platform === "win32",
  });
  const wipe = spawnSync("npx", ["prisma", "db", "execute", "--url", testUrl, "--stdin"], {
    input: "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;", stdio: ["pipe", "inherit", "inherit"], shell: process.platform === "win32",
  });
  if (wipe.status !== 0) process.exit(wipe.status ?? 1);
  for (const [cmd, a] of [["npx", ["prisma", "migrate", "deploy"]], ["npx", ["tsx", "--conditions=react-server", "prisma/seed.ts"]]]) {
    const r = run(cmd, a);
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
  console.log(`Test database "${testDb}" is ready.`);
} else if (args[0] === "next") {
  // Run the Next.js CLI in this same process (no extra shell/child layer), so stopping this
  // process stops the server too and nothing is left running against the test database.
  process.env.DATABASE_URL = testUrl;
  const { createRequire } = await import("node:module");
  const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
  process.argv = [process.argv[0], nextBin, ...args.slice(1)];
  await import(pathToFileURL(nextBin).href);
} else if (args.length) {
  const r = run(args[0], args.slice(1));
  process.exit(r.status ?? 1);
} else {
  console.error("Usage: with-test-db.mjs --reset | <command> [args...]");
  process.exit(1);
}
