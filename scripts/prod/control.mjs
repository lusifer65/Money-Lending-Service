// npm run prod:start   start the production server in the background (log: LoanManager/logs/server.log)
// npm run prod:stop    stop it
// npm run prod:status  is it running?
import { closeSync, existsSync, openSync, readFileSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { P, loadConfig, portInUse } from "./common.mjs";

const cmd = process.argv[2];
const cfg = loadConfig();
const port = cfg.HTTPS_PORT || 443;
const pid = existsSync(P.pid) ? Number(readFileSync(P.pid, "utf8")) : null;
const alive = (p) => { try { process.kill(p, 0); return true; } catch { return false; } };
const url = `https://localhost${String(port) === "443" ? "" : `:${port}`}`;

if (cmd === "start") {
  if (await portInUse(port)) { console.log(`Already running: ${url}`); process.exit(0); }
  const out = openSync(path.join(P.logs, "server.log"), "a");
  const child = spawn(process.execPath, [path.join(P.app, "scripts", "prod", "server.mjs")], {
    cwd: P.app, detached: true, stdio: ["ignore", out, out], windowsHide: true,
  });
  child.unref();
  closeSync(out);
  for (let i = 0; i < 60 && !(await portInUse(port)); i++) await new Promise((r) => setTimeout(r, 500));
  if (await portInUse(port)) console.log(`✓ Running: ${url}`);
  else { console.error(`Did not start. See ${path.join(P.logs, "server.log")}`); process.exit(1); }
} else if (cmd === "stop") {
  if (pid && alive(pid)) {
    if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(pid, "SIGTERM");
    console.log("✓ Stopped");
  } else console.log("Not running");
  rmSync(P.pid, { force: true });
} else if (cmd === "status") {
  console.log(await portInUse(port) ? `Running: ${url}` : "Not running");
} else {
  console.error("Usage: control.mjs start|stop|status");
  process.exit(1);
}
