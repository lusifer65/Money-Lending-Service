// Windows Task Scheduler entries for this user (no administrator rights needed):
//   npm run prod:tasks -- install [server|backup]   start the server when you log in and/or daily backup at BACKUP_TIME (default 21:00)
//   npm run prod:tasks -- remove      remove both
//   npm run prod:tasks -- status
import { writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { P, loadConfig } from "./common.mjs";

const cfg = loadConfig();
const cmd = process.argv[2];
const SERVER = "LoanManager Server";
const BACKUP = "LoanManager Daily Backup";
const node = process.execPath;
const sch = (args) => spawnSync("schtasks", args, { encoding: "utf8" });

if (cmd === "install") {
  // Small launcher files, so the scheduled commands stay simple and visible.
  const startCmd = path.join(P.home, "start-server.cmd");
  const backupCmd = path.join(P.home, "backup-now.cmd");
  writeFileSync(startCmd, `@echo off\r\ncd /d "${P.app}"\r\n"${node}" "${path.join(P.app, "scripts", "prod", "control.mjs")}" start\r\n`);
  writeFileSync(backupCmd, `@echo off\r\ncd /d "${P.app}"\r\n"${node}" "${path.join(P.app, "scripts", "prod", "backup.mjs")}" >> "${path.join(P.logs, "backup-task.out")}" 2>&1\r\n`);
  const time = cfg.BACKUP_TIME || "21:00";
  const only = process.argv[3];
  for (const [name, args] of [
    [SERVER, ["/Create", "/TN", SERVER, "/SC", "ONLOGON", "/TR", `"${startCmd}"`, "/RL", "LIMITED", "/F"]],
    [BACKUP, ["/Create", "/TN", BACKUP, "/SC", "DAILY", "/ST", time, "/TR", `"${backupCmd}"`, "/RL", "LIMITED", "/F"]],
  ].filter(([n]) => !only || (only === "server" ? n === SERVER : n === BACKUP))) {
    const r = sch(args);
    console.log(r.status === 0 ? `✓ ${name}` : `✗ ${name}: ${r.stderr || r.stdout}`);
  }
  console.log(`Daily backup time: ${time} (runs only if the PC is on). Server task: starts when you log in.`);
} else if (cmd === "remove") {
  for (const n of [SERVER, BACKUP]) { const r = sch(["/Delete", "/TN", n, "/F"]); console.log(r.status === 0 ? `✓ removed ${n}` : `- ${n} not found`); }
} else if (cmd === "status") {
  for (const n of [SERVER, BACKUP]) { const r = sch(["/Query", "/TN", n, "/FO", "LIST"]); console.log(r.status === 0 ? r.stdout.split(/\r?\n/).filter((l) => /TaskName|Next Run|Status/.test(l)).join("\n") : `${n}: not installed`); }
} else {
  console.error("Usage: tasks.mjs install|remove|status");
  process.exit(1);
}
