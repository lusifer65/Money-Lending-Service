// Deploys the current project code to the production folder and builds it.
//   npm run prod:deploy
// Steps: copy code (no .git, no dev .env, no dev uploads) → apply database migrations → production build.
// Stop the server first (npm run prod:stop); start it again afterwards (npm run prod:start).
import { existsSync } from "node:fs";
import path from "node:path";
import { P, loadConfig, portInUse, prodEnv, run } from "./common.mjs";

const cfg = loadConfig();
if (await portInUse(cfg.HTTPS_PORT || 443)) {
  console.error("The production server is running. Stop it first: npm run prod:stop");
  process.exit(1);
}
const src = process.cwd();
if (!existsSync(path.join(src, "prisma", "schema.prisma"))) { console.error("Run this from the project folder"); process.exit(1); }
if (path.resolve(src) === path.resolve(P.app)) { console.error("Run this from the development project folder, not the deployed copy"); process.exit(1); }

console.log(`Copying code to ${P.app} …`);
const rc = run("robocopy", [src, P.app, "/MIR", "/NFL", "/NDL", "/NJH", "/NJS", "/NP",
  "/XD", ".git", ".next", "storage", ".claude", "test-results", "backups",
  "/XF", ".env", ".env.local", ".env.development*", ".env.production*", ".env.test*"]);
if (rc >= 8) { console.error(`Copy failed (robocopy code ${rc})`); process.exit(1); }

const env = prodEnv(cfg);
const sh = process.platform === "win32";
console.log("Applying database migrations …");
if (run("npx", ["prisma", "migrate", "deploy"], { cwd: P.app, env, shell: sh }) !== 0) process.exit(1);
console.log("Building (takes a few minutes) …");
if (run("npx", ["next", "build"], { cwd: P.app, env, shell: sh }) !== 0) process.exit(1);
console.log("\n✓ Deployed. Start it with: npm run prod:start");
