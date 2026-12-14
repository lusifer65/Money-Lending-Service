// Runs a command inside the deployed app folder with the PRODUCTION config (never the dev .env).
//   node scripts/prod/with-prod.mjs <command> [args...]
import { existsSync } from "node:fs";
import { P, loadConfig, prodEnv, run } from "./common.mjs";

const cfg = loadConfig();
if (!existsSync(P.app)) { console.error("Not deployed yet. Run: npm run prod:deploy"); process.exit(1); }
const [cmd, ...args] = process.argv.slice(2);
process.exit(run(cmd, args, { cwd: P.app, env: prodEnv(cfg), shell: process.platform === "win32" }));
