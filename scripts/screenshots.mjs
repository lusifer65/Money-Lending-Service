// Captures README screenshots from a running app with the DEMO seed data (never real customers).
//   1. npm run test:db            (fresh seed in the separate test database)
//   2. npm run dev:test  (or a built server on the test DB)
//   3. node scripts/screenshots.mjs [baseUrl]     → docs/screenshots/*.png
// Drives a headless Chrome/Edge over the DevTools protocol; no extra npm packages.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.argv[2] ?? "http://localhost:3001";
const OUT = path.resolve("docs/screenshots");
const BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];
const exe = BROWSERS.find((b) => existsSync(b));
if (!exe) throw new Error("Chrome or Edge not found");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(path.join(os.tmpdir(), "shots-"));
const port = 9300 + Math.floor(Math.random() * 500);
const browser = spawn(exe, [`--headless=new`, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "--force-device-scale-factor=2", "about:blank"], { stdio: "ignore" });

let ws, nextId = 0;
const pending = new Map();
const events = [];
function send(method, params = {}) {
  const id = ++nextId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = tabs.find((t) => t.type === "page");
      if (page) {
        ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
        ws.onmessage = (m) => {
          const msg = JSON.parse(m.data);
          if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result); }
          else if (msg.method) events.push(msg.method);
        };
        return;
      }
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("Could not connect to the browser");
}
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
async function viewport(width, height, mobile) {
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile });
}
async function go(url, wait = 2500) {
  events.length = 0;
  await send("Page.navigate", { url: BASE + url });
  for (let i = 0; i < 60 && !events.includes("Page.loadEventFired"); i++) await sleep(100);
  await sleep(wait); // let client components hydrate
}
async function shot(name, { full = false } = {}) {
  let clip;
  if (full) {
    const h = await evaluate("Math.min(document.documentElement.scrollHeight, 2600)");
    const w = await evaluate("document.documentElement.clientWidth");
    clip = { x: 0, y: 0, width: w, height: h, scale: 1 };
  }
  const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(clip ? { clip } : {}) });
  writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data, "base64"));
  console.log(`  ✓ ${name}.png`);
}
const api = (url, body) => evaluate(`fetch(${JSON.stringify(url)}, { method: "POST", headers: { "content-type": "application/json" }, body: ${JSON.stringify(JSON.stringify(body))} }).then(r => r.status)`);
const logout = () => evaluate(`fetch("/api/auth/logout", { method: "POST" }).then(() => sessionStorage.clear())`);

try {
  mkdirSync(OUT, { recursive: true });
  await connect();
  await send("Page.enable");
  await send("Runtime.enable");

  // Login screen
  await viewport(1280, 800, false);
  await go("/login");
  await shot("login");

  // Collector: ask the demo customer for a document so the customer screens show the request flow
  await api("/api/auth/staff/login", { identifier: "9000000002", password: "Collector@Dev123" });
  const customerId = await evaluate(`fetch("/api/customers").then(r => r.json()).then(d => (d.customers ?? d.items ?? [])[0]?.id)`);
  if (customerId) await api("/api/upload-requests", { customerId, kind: "DOCUMENT", docType: "PAN", message: "Please send a clear photo of your PAN card" });

  await viewport(390, 844, true);
  await go("/collector");
  await shot("collector-home-mobile");
  await go("/collector/customers?new=1", 3000);
  await shot("collector-new-customer-mobile");
  await logout();

  // Admin
  await viewport(1280, 800, false);
  await api("/api/auth/staff/login", { identifier: "admin@example.com", password: "Admin@Dev12345" });
  await go("/admin");
  await shot("admin-dashboard", { full: true });
  await go("/admin/loans");
  await shot("admin-running-loans");
  const loanId = await evaluate(`[...document.querySelectorAll('a[href^="/admin/loans/"]')].map(a => a.getAttribute("href")).find(h => /\\/admin\\/loans\\/c/.test(h))`);
  if (loanId) { await go(loanId); await shot("admin-loan-detail", { full: true }); }
  await go("/admin/cash");
  await shot("admin-collector-cash");
  await go("/admin/audit");
  await shot("admin-audit-log");
  await logout();

  // Customer (mobile)
  await viewport(390, 844, true);
  await api("/api/auth/customer/login", { mobile: "9876543210", password: "Customer@Dev123" });
  await go("/customer", 3000);
  await shot("customer-popup-mobile");
  await evaluate(`[...document.querySelectorAll("dialog[open] button")].find(b => /Later/.test(b.innerText))?.click()`);
  await sleep(500);
  await shot("customer-dashboard-mobile");
  await logout();
  console.log(`\nSaved to ${OUT}`);
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  browser.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true });
}
