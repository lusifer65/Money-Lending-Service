// Production server for the local network: HTTPS with our own certificate, plain HTTP only redirects.
// Run from the deployed app folder (npm run prod:start does this). Logs go to LoanManager/logs/server.log.
import { createReadStream, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { createRequire } from "node:module";
import path from "node:path";
import { P, loadConfig } from "./common.mjs";

const cfg = loadConfig();
// Production config wins over anything inherited from the environment.
Object.assign(process.env, cfg, { NODE_ENV: "production" });
const httpsPort = Number(cfg.HTTPS_PORT || 443);
const httpPort = Number(cfg.HTTP_PORT || 80);
const appDir = process.cwd();
if (!existsSync(path.join(appDir, ".next", "BUILD_ID"))) {
  console.error(`No production build in ${appDir}. Run: npm run prod:deploy`);
  process.exit(1);
}
const cert = { key: readFileSync(path.join(P.certs, "server.key")), cert: readFileSync(path.join(P.certs, "server.crt")) };
const caFile = path.join(P.certs, "ca.crt");

const next = createRequire(path.join(appDir, "package.json"))("next");
const app = next({ dev: false, dir: appDir });
const handle = app.getRequestHandler();
await app.prepare();

const log = (...a) => console.log(new Date().toISOString(), ...a);

/** Phones install this once so they trust the local HTTPS certificate. Public by nature (no secret). */
function serveCa(res) {
  res.writeHead(200, { "content-type": "application/x-x509-ca-cert", "content-disposition": 'attachment; filename="local-ca.crt"' });
  createReadStream(caFile).pipe(res);
}

// Search engines, AI crawlers, link-preview bots and scanners get nothing: not even the login page.
const BOTS = /bot\b|bot\/|crawl|spider|slurp|scrapy|python-requests|aiohttp|httpx|go-http-client|java\/|wget|headless|phantom|puppeteer|playwright|selenium|gptbot|chatgpt|oai-searchbot|claude|anthropic|perplexity|cohere|bytespider|ccbot|diffbot|amazonbot|applebot|google-extended|googleother|facebookexternalhit|meta-externalagent|whatsapp|telegram|slack|discord|skype|linkedin|twitter|pinterest|bingpreview|yandex|baidu|semrush|ahrefs|mj12|dotbot|petalbot|censys|zgrab|masscan|nmap|nuclei|nikto/i;
const ROBOTS = "User-agent: *\nDisallow: /\n";
const NOINDEX = "noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai";

const server = https.createServer(cert, (req, res) => {
  if (req.url === "/robots.txt") { res.writeHead(200, { "content-type": "text/plain", "x-robots-tag": NOINDEX }); return res.end(ROBOTS); }
  if (BOTS.test(req.headers["user-agent"] ?? "")) { res.writeHead(404, { "content-type": "text/plain", "x-robots-tag": NOINDEX }); return res.end("Not found"); }
  // The app rate-limits per client IP. Set it from the real socket; never trust a client-sent value.
  req.headers["x-forwarded-for"] = req.socket.remoteAddress?.replace(/^::ffff:/, "") ?? "";
  delete req.headers["x-forwarded-host"];
  delete req.headers["x-real-ip"];
  if (req.url === "/ca.crt") return serveCa(res);
  handle(req, res).catch((e) => { log("request error", e); res.statusCode = 500; res.end("Error"); });
});
server.listen(httpsPort, "0.0.0.0", () => log(`Loan Manager running: https://localhost${httpsPort === 443 ? "" : `:${httpsPort}`}`));

const redirect = http.createServer((req, res) => {
  if (req.url === "/ca.crt") return serveCa(res);
  const host = (req.headers.host ?? "localhost").replace(/:\d+$/, "");
  res.writeHead(301, { location: `https://${host}${httpsPort === 443 ? "" : `:${httpsPort}`}${req.url ?? "/"}` });
  res.end();
});
redirect.on("error", (e) => log(`HTTP redirect on port ${httpPort} not started:`, e.message));
redirect.listen(httpPort, "0.0.0.0");

writeFileSync(P.pid, String(process.pid));
const stop = () => { log("stopping"); rmSync(P.pid, { force: true }); server.close(); redirect.close(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
