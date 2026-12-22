// End-to-end workflow + access-control checks against a running dev server.
// Usage: npm run test:db && npm run dev:test   (in another terminal), then: npm run test:e2e:testdb
// Runs against the separate _test database so the dev data stays clean.
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const ADMIN = { id: "admin@example.com", pw: process.env.SEED_ADMIN_PASSWORD ?? "Admin@Dev12345" };
const RAMESH = { id: "9000000002", pw: process.env.SEED_COLLECTOR_PASSWORD ?? "Collector@Dev123" };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}`, extra ?? ""); }
}

class Client {
  cookie = "";
  async req(method: string, path: string, body?: unknown, opts: { origin?: string | null } = {}) {
    const headers: Record<string, string> = {};
    if (this.cookie) headers.cookie = this.cookie;
    if (opts.origin !== null) headers.origin = opts.origin ?? BASE;
    let payload: BodyInit | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
    const res = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual" });
    const set = res.headers.get("set-cookie");
    if (set) {
      const m = set.match(/(lm_session|__Host-lm_session)=([^;]*)/);
      if (m) this.cookie = m[2] ? `${m[1]}=${m[2]}` : "";
    }
    const ct = res.headers.get("content-type") ?? "";
    const data = ct.includes("json") ? await res.json() : await res.text();
    return { status: res.status, data: data as any, headers: res.headers };
  }
  get = (p: string) => this.req("GET", p);
  post = (p: string, b?: unknown) => this.req("POST", p, b ?? {});
  patch = (p: string, b: unknown) => this.req("PATCH", p, b);
}

async function staffLogin(c: Client, identifier: string, password: string) {
  const r = await c.post("/api/auth/staff/login", { identifier, password });
  return r.status;
}

const rnd = (n: number) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");
const mobile = () => `9${rnd(9)}`;
// Generate a checksum-valid Aadhaar-format test number.
function aadhaar() {
  const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
  const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
  const INV = [0,4,3,2,1,5,6,7,8,9];
  const base = `${2 + Math.floor(Math.random() * 8)}${rnd(10)}`;
  let c = 0;
  base.split("").reverse().map(Number).forEach((d, i) => { c = D[c][P[(i + 1) % 8][d]]; });
  return base + INV[c];
}
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const dayOffset = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + n * 86_400_000));

function payForm(fields: Record<string, string>, withProof = false) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  if (withProof) fd.set("proof", new File([PNG], "proof.png", { type: "image/png" }));
  return fd;
}

async function main() {
  const prisma = new PrismaClient();
  const admin = new Client(), colA = new Client(), colB = new Client(), cust = new Client(), anon = new Client();

  // Safety: refuse to run unless both this script and the server use the TEST database.
  // (A plain `npm run dev` on the same port would otherwise get test data written into the dev DB.)
  const [{ db }] = await prisma.$queryRawUnsafe<{ db: string }[]>("select current_database() as db");
  if (!db.endsWith("_test")) throw new Error(`Refusing to run: script database is "${db}", not a _test database`);
  const probeStart = new Date(Date.now() - 2_000);
  await staffLogin(admin, ADMIN.id, ADMIN.pw);
  const probe = await prisma.session.findFirst({ where: { createdAt: { gte: probeStart }, user: { email: ADMIN.id } } });
  if (!probe) throw new Error(`Refusing to run: the server at ${BASE} is not using "${db}". Stop any normal "npm run dev" and start "npm run dev:test".`);

  console.log("\n— Authentication & CSRF");
  check("unauthenticated API → 401", (await anon.get("/api/customers")).status === 401);
  check("POST without Origin → 403 (CSRF)", (await anon.req("POST", "/api/auth/staff/login", { identifier: "x", password: "y" }, { origin: null })).status === 403);
  check("POST from foreign Origin → 403", (await anon.req("POST", "/api/auth/staff/login", { identifier: "x", password: "y" }, { origin: "https://evil.example" })).status === 403);
  check("wrong password → 401", (await anon.post("/api/auth/staff/login", { identifier: ADMIN.id, password: "wrong-password" })).status === 401);
  check("admin login (password only, no OTP step)", (await staffLogin(admin, ADMIN.id, ADMIN.pw)) === 200 && (await admin.get("/api/auth/me")).status === 200);
  check("old OTP endpoints are gone", (await anon.post("/api/auth/otp/request", { mobile: "9000000002" })).status === 404);
  check("collector B (Ramesh) login", (await staffLogin(colB, RAMESH.id, RAMESH.pw)) === 200);

  console.log("\n— Collector management");
  const colAMobile = mobile();
  check("weak password rejected", (await admin.post("/api/collectors", { name: "Weak", mobile: mobile(), password: "short" })).status === 400);
  const ca = await admin.post("/api/collectors", { name: "Test Collector A", mobile: colAMobile, password: "TestPass@12345" });
  check("admin creates collector A", ca.status === 200, ca.data);
  check("collector A login", (await staffLogin(colA, colAMobile, "TestPass@12345")) === 200);
  check("collector cannot create collectors → 403", (await colA.post("/api/collectors", { name: "X", mobile: mobile(), password: "TestPass@12345" })).status === 403);

  console.log("\n— Customer onboarding (collector A)");
  const custMobile = mobile();
  const aad = aadhaar();
  const bad = await colA.post("/api/customers", { name: "Bad", mobile: "12345", address: "x", age: 10, occupation: "x", pincode: "12", district: "x", state: "x" });
  check("invalid customer input → 400", bad.status === 400);
  const cr = await colA.post("/api/customers", {
    name: "E2E Customer", mobile: custMobile, address: "Ward 4, Test Nagar", age: 35, occupation: "Tailor",
    pincode: "302001", district: "Jaipur", state: "Rajasthan", aadhaar: aad, bankAccount: "998877665544", bankIfsc: "SBIN0001234",
  });
  check("collector A creates customer", cr.status === 200, cr.data);
  const customerId = cr.data.id as string;
  check("duplicate Aadhaar blocked → 409", (await colA.post("/api/customers", { name: "Dup", mobile: mobile(), address: "Somewhere 1", age: 30, occupation: "Shop", pincode: "302001", district: "Jaipur", state: "Rajasthan", aadhaar: aad })).status === 409);
  check("occupation typed on a new customer is saved to the list", (await colA.get("/api/occupations")).data.occupations.some((o: { name: string }) => o.name === "Tailor"));
  const fdCust = new FormData();
  for (const [k, v] of Object.entries({ name: "Photo Customer", mobile: mobile(), address: "Lane 2", age: "40", occupation: "E2E Pottery", pincode: "302001", district: "Jaipur", state: "Rajasthan" })) fdCust.set(k, v);
  for (const f of ["photo", "aadhaarPhoto", "aadhaarBackPhoto", "panPhoto", "chequePhoto"]) fdCust.set(f, new File([PNG], `${f}.png`, { type: "image/png" }));
  const crPhotos = await colA.req("POST", "/api/customers", fdCust);
  check("customer created with photo, Aadhaar front/back, PAN and cheque uploads", crPhotos.status === 200
    && (await prisma.document.count({ where: { customerId: crPhotos.data.id, type: { in: ["PHOTO", "AADHAAR", "AADHAAR_BACK", "PAN", "CANCELLED_CHEQUE"] } } })) === 5, crPhotos.data);
  const fdBoth = new FormData();
  fdBoth.set("type", "AADHAAR"); fdBoth.set("customerId", crPhotos.data.id); fdBoth.set("bothSides", "true"); fdBoth.set("file", new File([PNG], "aadhaar-both.png", { type: "image/png" }));
  check("Aadhaar upload marked 'both sides in one file'", (await colA.req("POST", "/api/documents", fdBoth)).status === 200
    && (await prisma.customer.findUnique({ where: { id: crPhotos.data.id } }))?.aadhaarBothSides === true);
  const occ = (await admin.get("/api/occupations")).data.occupations.find((o: { name: string }) => o.name === "E2E Pottery");
  check("collector cannot delete an occupation → 403", !!occ && (await colA.req("DELETE", `/api/occupations/${occ.id}`)).status === 403);
  check("admin deletes an occupation", (await admin.req("DELETE", `/api/occupations/${occ.id}`)).status === 200
    && !(await admin.get("/api/occupations")).data.occupations.some((o: { name: string }) => o.name === "E2E Pottery"));
  const base21 = { mobile: mobile(), address: "Lane 3", occupation: "Tailor", pincode: "302001", district: "Jaipur", state: "Rajasthan" };
  check("age 20 rejected (must be more than 20) → 400", (await colA.post("/api/customers", { ...base21, name: "Young", age: 20 })).status === 400);
  check("Aadhaar with spaces rejected (12 digits only) → 400", (await colA.post("/api/customers", { ...base21, name: "Spaces", age: 30, aadhaar: `${aad.slice(0, 4)} ${aad.slice(4, 8)} ${aad.slice(8)}` })).status === 400);
  check("Aadhaar with 11 digits rejected → 400", (await colA.post("/api/customers", { ...base21, name: "Short", age: 30, aadhaar: aad.slice(0, 11) })).status === 400);
  const shop = await colA.post("/api/customers", { ...base21, name: "Shop Owner", age: 21, shopName: "Sharma Kirana" });
  check("age 21 accepted, shop name saved", shop.status === 200 && (await prisma.customer.findUnique({ where: { id: shop.data.id } }))?.shopName === "Sharma Kirana", shop.data);
  // Only photo + Aadhaar are required; admin can make any of them optional for one customer.
  const kc = await colA.post("/api/customers", { name: "Waiver Customer", mobile: mobile(), address: "Lane 9", age: 30, occupation: "Tailor", pincode: "302001", district: "Jaipur", state: "Rajasthan", aadhaar: aadhaar(), bankAccount: "112233445566" });
  check("collector cannot set KYC optional at creation → 403", (await colA.post("/api/customers", { name: "No Waiver", mobile: mobile(), address: "Lane 9", age: 30, occupation: "Tailor", pincode: "302001", district: "Jaipur", state: "Rajasthan", kycOptional: ["PHOTO"] })).status === 403);
  check("collector cannot make a KYC document optional → 403", (await colA.post(`/api/customers/${kc.data.id}/kyc-optional`, { type: "PHOTO", optional: true })).status === 403);
  const fdA = new FormData();
  fdA.set("type", "AADHAAR"); fdA.set("customerId", kc.data.id); fdA.set("bothSides", "true"); fdA.set("file", new File([PNG], "a.png", { type: "image/png" }));
  await colA.req("POST", "/api/documents", fdA);
  check("admin makes customer photo optional", (await admin.post(`/api/customers/${kc.data.id}/kyc-optional`, { type: "PHOTO", optional: true })).status === 200
    && (await prisma.auditLog.count({ where: { action: "CUSTOMER_KYC_OPTIONAL", entityId: kc.data.id } })) === 1);
  const kLoan = await colA.post("/api/loans", { customerId: kc.data.id, requestedAmount: 5000, totalToCollect: 6000, requestedInstalments: 30, skipSundays: false, purpose: "Stock" });
  const kSub = await colA.post(`/api/loans/${kLoan.data.id}/submit`);
  check("loan submits with Aadhaar (both sides) only, PAN not needed, photo made optional", kSub.status === 200 && kSub.data.status === "SUBMITTED", kSub.data);
  check("bad pincode → 400", (await colA.get("/api/pincode/12ab")).status === 400);
  check("customer cannot use pincode lookup → 401", (await anon.get("/api/pincode/302001")).status === 401);
  const view = await colA.get(`/api/customers/${customerId}`);
  check("collector view has no Aadhaar/bank fields", view.status === 200 && !("aadhaarMasked" in view.data.customer) && !JSON.stringify(view.data).includes(aad));
  const adminView = await admin.get(`/api/customers/${customerId}`);
  check("admin view shows masked Aadhaar only", adminView.data.customer.aadhaarMasked === `XXXX XXXX ${aad.slice(-4)}` && !JSON.stringify(adminView.data).includes(aad));
  const row = await prisma.customer.findUnique({ where: { id: customerId } });
  check("Aadhaar & bank encrypted at rest", !!row?.aadhaarEnc?.startsWith("v1.") && !row.aadhaarEnc.includes(aad) && !row.bankAccountEnc?.includes("998877665544"));

  const docIds: Record<string, string> = {};
  for (const type of ["PHOTO", "AADHAAR", "AADHAAR_BACK", "PAN"]) {
    const fd = new FormData();
    fd.set("type", type); fd.set("customerId", customerId); fd.set("file", new File([PNG], `${type}.png`, { type: "image/png" }));
    const up = await colA.req("POST", "/api/documents", fd);
    docIds[type] = up.data.id;
    check(`upload ${type}`, up.status === 200, up.data);
  }
  const fake = new FormData();
  fake.set("type", "OTHER_KYC"); fake.set("customerId", customerId); fake.set("file", new File([Buffer.from("<script>alert(1)</script>")], "x.png", { type: "image/png" }));
  check("disguised non-image upload rejected → 415", (await colA.req("POST", "/api/documents", fake)).status === 415);

  console.log("\n— Data isolation between collectors");
  check("collector B cannot read A's customer → 404", (await colB.get(`/api/customers/${customerId}`)).status === 404);
  check("collector B cannot list A's customer", !JSON.stringify((await colB.get("/api/customers")).data).includes(customerId));
  const docsA = await colA.get(`/api/documents?customerId=${customerId}`);
  const aadDoc = docsA.data.documents.find((d: any) => d.type === "AADHAAR");
  const photoDoc = docsA.data.documents.find((d: any) => d.type === "PHOTO");
  check("collector gets no URL for Aadhaar doc", aadDoc && aadDoc.url === null);
  check("collector can view customer photo", photoDoc?.url && (await colA.get(photoDoc.url)).status === 200);
  check("collector B cannot use A's signed photo URL → 403", (await colB.get(photoDoc.url)).status === 403);
  check("forged file signature → 403", (await colA.get(`/api/files/${docIds.AADHAAR}?exp=9999999999&sig=deadbeef`)).status === 403);
  const docsAdmin = await admin.get(`/api/documents?customerId=${customerId}`);
  const adminAad = docsAdmin.data.documents.find((d: any) => d.type === "AADHAAR");
  const fileRes = await admin.get(adminAad.url);
  check("admin can open Aadhaar doc (decrypted)", fileRes.status === 200);
  check("stored file is encrypted on disk", !(await import("node:fs")).readFileSync(`${process.env.UPLOAD_DIR ?? "./storage/uploads"}/${(await prisma.document.findUnique({ where: { id: docIds.AADHAAR } }))!.storageKey}`).includes(PNG.subarray(1, 4)));

  console.log("\n— Loan application & approval");
  const appBase = { customerId, requestedAmount: 10000, requestedInstalments: 50, skipSundays: false, purpose: "Sewing machine" };
  check("collect amount below amount given → 400", (await colA.post("/api/loans", { ...appBase, totalToCollect: 9000 })).status === 400);
  check("collect amount above 2× given → 400", (await colA.post("/api/loans", { ...appBase, totalToCollect: 20001 })).status === 400);
  check("fee waived below 0.5% → 400", (await colA.post("/api/loans", { ...appBase, totalToCollect: 12000, processingFee: 49.99 })).status === 400);
  check("fee above 2% → 400", (await colA.post("/api/loans", { ...appBase, totalToCollect: 12000, processingFee: 200.01 })).status === 400);
  {
    const big = { ...appBase, requestedAmount: 80000, totalToCollect: 90000 }; // 2% would be ₹1,600
    const over = await colA.post("/api/loans", { ...big, processingFee: 1000.01 });
    check("fee above ₹1,000 → 400 even within 2%", over.status === 400 && JSON.stringify(over.data).includes("1,000"), over.data);
    const { processingFeeBounds } = await import("../src/lib/policy");
    const b80 = processingFeeBounds(8_000_000), b500 = processingFeeBounds(50_000_000);
    check("fee limits: ₹80,000 → ₹400–₹1,000 (default ₹800); ₹5,00,000 → ₹1,000", b80.minPaise === 40_000 && b80.maxPaise === 100_000 && b80.defaultPaise === 80_000 && [b500.minPaise, b500.defaultPaise, b500.maxPaise].every((x) => x === 100_000));
  }
  // Application with "Additional document" files (video + audio), sent as multipart.
  const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(64, 1)]);
  const MP3 = Buffer.concat([Buffer.from("ID3"), Buffer.alloc(64, 2)]);
  const appForm = (files: [Buffer, string, string][]) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ customerId, requestedAmount: "10000", totalToCollect: "12000", requestedInstalments: "50", skipSundays: "false", purpose: "Sewing machine" })) fd.set(k, v);
    for (const [buf, name, type] of files) fd.append("attachment", new File([new Uint8Array(buf)], name, { type }));
    return fd;
  };
  const loansBefore = await prisma.loan.count({ where: { customerId } });
  check("application with a non-media file is refused → 415", (await colA.req("POST", "/api/loans", appForm([[Buffer.from("MZ not a video"), "x.exe", "video/mp4"]]))).status === 415);
  check("…and no half-saved application is left", (await prisma.loan.count({ where: { customerId } })) === loansBefore);
  check("more than 3 additional documents → 400", (await colA.req("POST", "/api/loans", appForm([[PNG, "a.png", "image/png"], [PNG, "b.png", "image/png"], [PNG, "c.png", "image/png"], [PNG, "d.png", "image/png"]]))).status === 400);
  const la = await colA.req("POST", "/api/loans", appForm([[MP4, "shop-visit.mp4", "video/mp4"], [MP3, "customer-voice.mp3", "audio/mpeg"]]));
  check("collector A creates application with a video and an audio file", la.status === 200, la.data);
  const loanId = la.data.id as string;
  const atts = await prisma.document.findMany({ where: { loanId, type: "LOAN_ATTACHMENT" }, select: { mimeType: true } });
  check("attachments stored as video/mp4 and audio/mpeg", atts.length === 2 && atts.some((d) => d.mimeType === "video/mp4") && atts.some((d) => d.mimeType === "audio/mpeg"), atts);
  const pdfForm = new FormData(); pdfForm.set("file", new File([Buffer.from("%PDF-1.4 demo")], "quote.pdf", { type: "application/pdf" }));
  check("admin adds a PDF to the loan later", (await admin.req("POST", `/api/loans/${loanId}/attachments`, pdfForm)).status === 200);
  const otherForm = new FormData(); otherForm.set("file", new File([PNG], "x.png", { type: "image/png" }));
  check("other collector cannot add to this loan → 404", (await colB.req("POST", `/api/loans/${loanId}/attachments`, otherForm)).status === 404);
  const colADocs = (await colA.get(`/api/documents?loanId=${loanId}`)).data.documents ?? [];
  check("collector can open the loan's attachments", colADocs.filter((d: any) => d.type === "LOAN_ATTACHMENT" && d.url).length === 3, colADocs);
  const vid = colADocs.find((d: any) => d.mimeType === "video/mp4");
  if (vid) { const r = await colA.req("GET", vid.url); check("video is served with its type", r.status === 200 && r.headers.get("content-type") === "video/mp4"); }
  {
    const db = new PrismaClient();
    const row = await db.loan.findUnique({ where: { id: loanId }, select: { requestedTotalPaise: true, requestedProcessingFeePaise: true, monthlyIncomePaise: true } });
    await db.$disconnect();
    check("proposal stored: collect ₹12,000, fee defaults to 1% = ₹100, no income needed", row?.requestedTotalPaise === 1_200_000 && row?.requestedProcessingFeePaise === 10_000 && row?.monthlyIncomePaise === null, row);
  }
  check("second open application blocked → 409", (await colA.post("/api/loans", { customerId, requestedAmount: 5000, totalToCollect: 6000, requestedInstalments: 10, processingFee: 25, skipSundays: false, purpose: "Again" })).status === 409);
  check("collector B cannot submit A's loan → 404", (await colB.post(`/api/loans/${loanId}/submit`)).status === 404);
  const sub = await colA.post(`/api/loans/${loanId}/submit`);
  check("submit → SUBMITTED", sub.data.status === "SUBMITTED", sub.data);
  const terms = { principal: 10000, totalToCollect: 12000, processingFee: 100, frequency: "DAILY", instalmentCount: 50, skipSundays: false };
  const allChecks = { kyc: true, affordability: true, documents: true, fraud: true };
  check("collector cannot approve → 403", (await colA.post(`/api/loans/${loanId}/decision`, { decision: "APPROVE", reason: "ok ok", checklist: allChecks, terms })).status === 403);
  check("admin approval outside policy (fee above 2%) → 400", (await admin.post(`/api/loans/${loanId}/decision`, { decision: "APPROVE", reason: "ok ok", checklist: allChecks, terms: { ...terms, processingFee: 200.01 } })).status === 400);
  check("admin approval outside policy (interest > 100%) → 400", (await admin.post(`/api/loans/${loanId}/decision`, { decision: "APPROVE", reason: "ok ok", checklist: allChecks, terms: { ...terms, totalToCollect: 20001 } })).status === 400);

  // Owner decision: admin needs only name + age for a customer, and can approve without documents, checklist or remarks.
  const min = await admin.post("/api/customers", { name: "Name Age Only", age: 30, mobile: "", address: "", occupation: "", pincode: "", collectorId: "" });
  check("admin creates a customer with only name and age", min.status === 200, min.data);
  check("…age is still required → 400", (await admin.post("/api/customers", { name: "No Age" })).status === 400);
  check("…a second one without a mobile is fine too", (await admin.post("/api/customers", { name: "Name Age Two", age: 31 })).status === 200);
  check("collector still needs mobile, address and occupation → 400", (await colA.post("/api/customers", { name: "Name Age Only", age: 30 })).status === 400);
  check("customer without a collector is hidden from collectors → 404", (await colA.get(`/api/customers/${min.data.id}`)).status === 404);
  check("setup code needs a mobile number first → 400", (await admin.post(`/api/customers/${min.data.id}/login-setup`)).status === 400);
  const mLoan = await admin.post("/api/loans", { customerId: min.data.id, requestedAmount: 5000, totalToCollect: 6000, requestedInstalments: 30, skipSundays: false, purpose: "Stock" });
  const mSub = await admin.post(`/api/loans/${mLoan.data.id}/submit`);
  check("admin submits without documents → SUBMITTED", mSub.data.status === "SUBMITTED" && mSub.data.missing.length > 0, mSub.data);
  const mTerms = { principal: 5000, totalToCollect: 6000, processingFee: 50, frequency: "DAILY", instalmentCount: 30, skipSundays: false };
  check("rejecting still needs a reason → 400", (await admin.post(`/api/loans/${mLoan.data.id}/decision`, { decision: "REJECT", reason: "" })).status === 400);
  const mAp = await admin.post(`/api/loans/${mLoan.data.id}/decision`, { decision: "APPROVE", reason: "", checklist: {}, terms: mTerms });
  check("admin approves without documents, checklist or remarks", mAp.status === 200 && mAp.data.status === "APPROVED", mAp.data);
  const mAudit = await prisma.auditLog.findFirst({ where: { action: "LOAN_APPROVE", entityId: mLoan.data.id } });
  check("…and the audit log records what was missing", JSON.stringify(mAudit).includes("missingKyc") && JSON.stringify(mAudit).includes("AADHAAR_NUMBER"));
  const mMobile = mobile();
  check("adding a mobile later creates the customer login", (await admin.req("PATCH", `/api/customers/${min.data.id}`, { mobile: mMobile })).status === 200
    && (await prisma.user.findUnique({ where: { mobile: mMobile } }))?.customerId === min.data.id
    && (await admin.post(`/api/customers/${min.data.id}/login-setup`)).status === 200);
  check("admin assigns a collector later", (await admin.post(`/api/customers/${min.data.id}/assign`, { collectorId: ca.data.id })).status === 200 && (await colA.get(`/api/customers/${min.data.id}`)).status === 200);
  const pend = await colA.post("/api/customers", { name: "KYC Pending", mobile: mobile(), address: "Lane 5", age: 30, occupation: "Tailor", pincode: "302001", district: "Jaipur", state: "Rajasthan" });
  const pLoan = await colA.post("/api/loans", { customerId: pend.data.id, requestedAmount: 5000, totalToCollect: 6000, requestedInstalments: 30, skipSundays: false, purpose: "Stock" });
  check("collector's application without documents → KYC_PENDING", (await colA.post(`/api/loans/${pLoan.data.id}/submit`)).data.status === "KYC_PENDING");
  check("collector cannot approve it → 403", (await colA.post(`/api/loans/${pLoan.data.id}/decision`, { decision: "APPROVE", checklist: {}, terms: mTerms })).status === 403);
  check("admin approves it straight from KYC Pending", (await admin.post(`/api/loans/${pLoan.data.id}/decision`, { decision: "APPROVE", checklist: {}, terms: mTerms })).data.status === "APPROVED");

  const ap = await admin.post(`/api/loans/${loanId}/decision`, { decision: "APPROVE", reason: "All checks passed", checklist: allChecks, terms });
  check("admin approves; total payable ₹12,000, instalment ₹240", ap.status === 200 && ap.data.totalPayablePaise === 1_200_000 && ap.data.instalmentPaise === 24_000, ap.data);
  check("APR disclosed (> flat rate)", ap.data.aprBps > 2000, ap.data.aprBps);

  console.log("\n— Disbursement");
  const accounts = (await admin.get("/api/company-accounts")).data.accounts;
  const acc = accounts.find((a: any) => a.active);
  const dfBase = { mode: "BANK_TRANSFER", reference: `UTR${rnd(10)}`, companyAccountId: acc.id, disbursedOn: dayOffset(-3), firstDueDate: dayOffset(-2) };
  check("disburse wrong amount → 400", (await admin.req("POST", `/api/loans/${loanId}/disburse`, payForm({ ...dfBase, amount: "10000" }, true))).status === 400);
  check("disburse without proof → 400", (await admin.req("POST", `/api/loans/${loanId}/disburse`, payForm({ ...dfBase, amount: "9900" }))).status === 400);
  const ds = await admin.req("POST", `/api/loans/${loanId}/disburse`, payForm({ ...dfBase, amount: "9900" }, true));
  check("admin disburses ₹9,900 with proof", ds.status === 200 && ds.data.instalments === 50, ds.data);

  check("single payment stored as one part", (await prisma.disbursementPart.count({ where: { loanId } })) === 1);
  {
    // Paid from two company accounts.
    const acc2 = accounts.find((a: any) => a.active && a.id !== acc.id);
    const c2 = await admin.post("/api/customers", { name: "Two Accounts", age: 33 });
    const l2 = await admin.post("/api/loans", { customerId: c2.data.id, requestedAmount: 5000, totalToCollect: 6000, requestedInstalments: 30, skipSundays: false, purpose: "Stock" });
    await admin.post(`/api/loans/${l2.data.id}/submit`);
    await admin.post(`/api/loans/${l2.data.id}/decision`, { decision: "APPROVE", terms: { principal: 5000, totalToCollect: 6000, processingFee: 50, frequency: "DAILY", instalmentCount: 30, skipSundays: false } });
    const p1 = { amount: 3000, mode: "UPI", companyAccountId: acc.id, reference: `UTR${rnd(10)}` };
    const p2 = { amount: 1950, mode: "BANK_TRANSFER", companyAccountId: acc2.id, reference: `UTR${rnd(10)}` };
    const send = (parts: unknown, proofs = 2) => {
      const fd = payForm({ parts: typeof parts === "string" ? parts : JSON.stringify(parts), disbursedOn: today(), firstDueDate: dayOffset(1) });
      for (let i = 0; i < proofs; i++) fd.append("proof", new File([PNG], `proof${i}.png`, { type: "image/png" }));
      return admin.req("POST", `/api/loans/${l2.data.id}/disburse`, fd);
    };
    check("two payments not adding up → 400", (await send([p1, { ...p2, amount: 1900 }])).status === 400);
    check("same UTR on both payments → 400", (await send([p1, { ...p2, reference: p1.reference }])).status === 400);
    check("negative part → 400", (await send([{ ...p1, amount: 5950 }, { ...p2, amount: -1000 }])).status === 400);
    check("unknown account in one payment → 400", (await send([p1, { ...p2, companyAccountId: c2.data.id }])).status === 400);
    check("broken payment list → 400", (await send("not json")).status === 400);
    check("more than 5 proofs → 400", (await send([p1, p2], 6)).status === 400);
    check("UTR already used on another loan → 409, nothing saved", (await send([p1, { ...p2, reference: dfBase.reference }])).status === 409
      && (await prisma.disbursementPart.count({ where: { loanId: l2.data.id } })) === 0 && (await prisma.loan.findUnique({ where: { id: l2.data.id } }))?.status === "APPROVED");
    const two = await send([p1, p2]);
    const saved = await prisma.disbursementPart.findMany({ where: { loanId: l2.data.id }, orderBy: { seq: "asc" } });
    check("disbursed from two accounts: ₹3,000 + ₹1,950", two.status === 200 && saved.length === 2 && saved[0].amountPaise === 300_000 && saved[1].amountPaise === 195_000 && saved[1].companyAccountId === acc2.id
      && (await prisma.loan.findUnique({ where: { id: l2.data.id } }))?.disbursedAmountPaise === 495_000, two.data);
    check("both proofs saved", (await prisma.document.count({ where: { loanId: l2.data.id, type: "DISBURSEMENT_PROOF" } })) === 2);
  }

  console.log("\n— Weekly and one-time repayment");
  {
    const wk = { customerId: shop.data.id, requestedAmount: 6000, totalToCollect: 7200, skipSundays: false, purpose: "Weekly stock" };
    check("weekly: more than 52 weeks → 400", (await colA.post("/api/loans", { ...wk, frequency: "WEEKLY", requestedInstalments: 53 })).status === 400);
    check("one-time without repay-after days → 400", (await colA.post("/api/loans", { ...wk, frequency: "ONE_TIME", requestedInstalments: 1 })).status === 400);
    check("one-time repay after 366 days → 400", (await colA.post("/api/loans", { ...wk, frequency: "ONE_TIME", requestedInstalments: 1, termDays: 366 })).status === 400);
    check("unknown frequency → 400", (await colA.post("/api/loans", { ...wk, frequency: "MONTHLY", requestedInstalments: 3 })).status === 400);
    const w = await colA.post("/api/loans", { ...wk, frequency: "WEEKLY", requestedInstalments: 12, skipSundays: true, processingFee: 120 });
    const wRow = w.status === 200 ? await prisma.loan.findUnique({ where: { id: w.data.id } }) : null;
    check("weekly application stored: 12 weeks, Sundays flag ignored, collector fee raised to 2%", wRow?.requestedFrequency === "WEEKLY" && wRow.requestedInstalments === 12 && wRow.requestedSkipSundays === false && wRow.requestedTermDays === null && wRow.requestedProcessingFeePaise === 12_000, w.data);
    const otc = await colA.post("/api/customers", { name: "One Time Customer", mobile: mobile(), address: "Lane 4", age: 35, occupation: "Tailor", pincode: "302001", district: "Jaipur", state: "Rajasthan" });
    const o = await colA.post("/api/loans", { ...wk, customerId: otc.data.id, frequency: "ONE_TIME", requestedInstalments: 40, termDays: 45 });
    const oRow = o.status === 200 ? await prisma.loan.findUnique({ where: { id: o.data.id } }) : null;
    check("one-time application stored: 1 instalment after 45 days", oRow?.requestedFrequency === "ONE_TIME" && oRow.requestedInstalments === 1 && oRow.requestedTermDays === 45, o.data);
    const { buildDueDates } = await import("../src/lib/loan-calc");
    const wd = buildDueDates(new Date(Date.UTC(2026, 0, 4)), 3, "WEEKLY", true);
    check("weekly due dates are 7 days apart (Sunday start kept)", wd.length === 3 && wd[1].getTime() - wd[0].getTime() === 7 * 86_400_000 && wd[2].getTime() - wd[1].getTime() === 7 * 86_400_000);
    check("one-time schedule has a single date", buildDueDates(new Date(Date.UTC(2026, 0, 4)), 5, "ONE_TIME", false).length === 1);

    // kLoan (submitted earlier as daily) — admin approves it as one-time instead.
    const kId = kLoan.data.id as string;
    const otTerms = { principal: 5000, totalToCollect: 6000, processingFee: 50, frequency: "ONE_TIME", instalmentCount: 1, termDays: 45, skipSundays: false };
    check("one-time approval without days → 400", (await admin.post(`/api/loans/${kId}/decision`, { decision: "APPROVE", reason: "ok ok", checklist: allChecks, terms: { ...otTerms, termDays: "" } })).status === 400);
    const oa = await admin.post(`/api/loans/${kId}/decision`, { decision: "APPROVE", reason: "One-time agreed", checklist: allChecks, terms: { ...otTerms, instalmentCount: 30 } });
    check("admin approves one-time: single payment ₹6,000", oa.status === 200 && oa.data.instalmentPaise === 600_000 && oa.data.totalPayablePaise === 600_000, oa.data);
    const kApproved = await prisma.loan.findUniqueOrThrow({ where: { id: kId } });
    check("approved one-time loan stores 1 instalment, 45 days", kApproved.frequency === "ONE_TIME" && kApproved.instalmentCount === 1 && kApproved.termDays === 45 && (kApproved.aprBps ?? 0) > 0, kApproved);
    const odBase = { mode: "UPI", companyAccountId: acc.id, disbursedOn: today(), amount: "4950" };
    check("one-time repayment date over 365 days → 400", (await admin.req("POST", `/api/loans/${kId}/disburse`, payForm({ ...odBase, reference: `UTR${rnd(10)}`, firstDueDate: dayOffset(400) }, true))).status === 400);
    const od = await admin.req("POST", `/api/loans/${kId}/disburse`, payForm({ ...odBase, reference: `UTR${rnd(10)}`, firstDueDate: dayOffset(60) }, true));
    const kDone = await prisma.loan.findUniqueOrThrow({ where: { id: kId }, include: { instalments: true } });
    check("one-time disbursed: 1 instalment of ₹6,000 due in 60 days", od.status === 200 && kDone.instalments.length === 1 && kDone.instalments[0].amountPaise === 600_000, od.data);
    check("term and APR follow the chosen repayment date (60 days)", kDone.termDays === 60 && kDone.aprBps !== kApproved.aprBps && (kDone.aprBps ?? 0) > 0, { termDays: kDone.termDays, apr: kDone.aprBps });
  }

  console.log("\n— Custom days, date given, money source, investment page");
  {
    const inv = async () => (await admin.get("/api/investment")).data;
    check("collector cannot read investment figures → 403", (await colA.get("/api/investment")).status === 403);
    const before = await inv();
    const c1 = await admin.post("/api/customers", { name: "Custom Days", age: 40 });
    const base = { customerId: c1.data.id, requestedAmount: 5000, totalToCollect: 6000, skipSundays: true, purpose: "Stock", frequency: "CUSTOM", requestedInstalments: 6 };
    check("custom without days → 400", (await admin.post("/api/loans", base)).status === 400);
    check("custom every 91 days → 400", (await admin.post("/api/loans", { ...base, termDays: 91 })).status === 400);
    const cl = await admin.post("/api/loans", { ...base, termDays: 5 });
    const cRow = await prisma.loan.findUnique({ where: { id: cl.data.id ?? "" } });
    check("custom application stored: every 5 days, 6 instalments", cRow?.requestedFrequency === "CUSTOM" && cRow.requestedTermDays === 5 && cRow.requestedInstalments === 6 && !cRow.requestedSkipSundays, cl.data);
    await admin.post(`/api/loans/${cl.data.id}/submit`);
    const cTerms = { principal: 5000, totalToCollect: 6000, processingFee: 50, frequency: "CUSTOM", instalmentCount: 6, termDays: 5, skipSundays: false };
    const decide = (x: object) => admin.post(`/api/loans/${cl.data.id}/decision`, { decision: "APPROVE", terms: cTerms, givenOn: dayOffset(-12), firstDueDate: dayOffset(-7), ...x });
    check("custom approval without number of instalments → 400", (await decide({ terms: { ...cTerms, instalmentCount: "" } })).status === 400);
    check("date given in the future → 400", (await decide({ givenOn: dayOffset(1), firstDueDate: dayOffset(5) })).status === 400);
    check("collection start not after date given → 400", (await decide({ firstDueDate: dayOffset(-12) })).status === 400);
    check("impossible date → 400", (await decide({ givenOn: "2026-02-31" })).status === 400);
    check("more from collections than available → 400", (await decide({ fromCollections: before.availablePaise / 100 + 1 })).status === 400);
    check("negative money source → 400", (await decide({ fromCollections: -1 })).status === 400);
    const cAp = await decide({ fromCollections: 500 });
    check("approved with a past date given and a start date", cAp.status === 200 && cAp.data.instalmentPaise === 100_000, cAp.data);
    check("approval alone does not count as invested", (await inv()).givenPaise === before.givenPaise);
    const cd = { mode: "UPI", companyAccountId: acc.id, amount: "4950", disbursedOn: dayOffset(-12), firstDueDate: dayOffset(-7) };
    check("disburse with more than available from collections → 400", (await admin.req("POST", `/api/loans/${cl.data.id}/disburse`, payForm({ ...cd, reference: `UTR${rnd(10)}`, fromCollections: "4900" }, true))).status === 400);
    const cDone = await admin.req("POST", `/api/loans/${cl.data.id}/disburse`, payForm({ ...cd, reference: `UTR${rnd(10)}`, fromCollections: "500" }, true));
    const rows = await prisma.instalment.findMany({ where: { loanId: cl.data.id }, orderBy: { seq: "asc" } });
    check("back-dated loan: 6 dues, first 7 days ago, then every 5 days", cDone.status === 200 && rows.length === 6 && rows[0].dueDate.getTime() === new Date(`${dayOffset(-7)}T00:00:00+05:30`).getTime()
      && rows.every((r, i) => i === 0 || r.dueDate.getTime() - rows[i - 1].dueDate.getTime() === 5 * 86_400_000), cDone.data);
    const mid = await inv();
    check("investment: ₹4,950 given = ₹4,450 own + ₹500 from collections", mid.givenPaise - before.givenPaise === 495_000 && mid.ownPaise - before.ownPaise === 445_000 && mid.reusedPaise - before.reusedPaise === 50_000 && before.availablePaise - mid.availablePaise === 50_000, mid);
    check("fee counts as earned when money is given", mid.earnedPaise - before.earnedPaise === 5_000);
    await admin.req("POST", "/api/payments", payForm({ loanId: cl.data.id, amount: "1200", paidOn: dayOffset(-7), method: "CASH", idempotencyKey: randomUUID() }));
    const after = await inv();
    check("₹1,200 collected adds ₹200 interest to earnings, not ₹1,200", after.collectedPaise - mid.collectedPaise === 120_000 && after.earnedPaise - mid.earnedPaise === 20_000, after);
    await admin.post(`/api/customers/${c1.data.id}/assign`, { collectorId: ca.data.id });
    const cView = await colA.get(`/api/loans/${cl.data.id}`);
    check("collector does not see the owner's money source", cView.status === 200 && cView.data.loan.fromCollectionsPaise === null, cView.data);
    // Collector commission: admin only, starts at 0, comes off earnings, never touches the customer's balance.
    const comm = (s: Client, amount: unknown, id = cl.data.id) => s.post(`/api/loans/${id}/commission`, { amount });
    const stored = async () => (await prisma.loan.findUniqueOrThrow({ where: { id: cl.data.id } })).commissionPaise;
    const outBefore = (await admin.get(`/api/loans/${cl.data.id}`)).data.loan;
    check("commission starts at 0", outBefore.commissionPaise === 0);
    check("collector cannot set commission → 403", (await comm(colA, 100)).status === 403);
    check("signed-out user cannot set commission → 401", (await comm(anon, 100)).status === 401);
    check("negative, blank, text, 3-decimal and too-large commission → 400", (await Promise.all([-1, "", null, "abc", 1.234, 5001].map((a) => comm(admin, a)))).every((r) => r.status === 400) && (await stored()) === 0);
    check("admin saves ₹150.50 commission", (await comm(admin, "150.50")).status === 200 && (await stored()) === 15_050);
    const inv2 = await inv();
    check("commission comes off earnings only", after.earnedPaise - inv2.earnedPaise === 15_050 && inv2.commissionPaise - after.commissionPaise === 15_050 && inv2.collectedPaise === after.collectedPaise && inv2.availablePaise === after.availablePaise);
    check("customer balance unchanged", (await admin.get(`/api/loans/${cl.data.id}`)).data.loan.ledger.outstandingPaise === outBefore.ledger.outstandingPaise);
    check("collector does not see the commission", (await colA.get(`/api/loans/${cl.data.id}`)).data.loan.commissionPaise === null);
    check("admin changes it back to 0; both changes audited", (await comm(admin, 0)).status === 200 && (await stored()) === 0 && (await prisma.auditLog.count({ where: { action: "LOAN_COMMISSION_SET", entityId: cl.data.id } })) === 2);
    const nc = await admin.post("/api/customers", { name: "Not Given Yet", age: 40 });
    const nd = await admin.post("/api/loans", { ...base, customerId: nc.data.id, termDays: 5 });
    check("commission before the money is given → 400", !!nd.data.id && (await comm(admin, 100, nd.data.id)).status === 400, nd.data);
    const invHtml = await admin.req("GET", "/admin/investment");
    check("admin opens the investment page; collector cannot", invHtml.status === 200 && (await colA.req("GET", "/admin/investment")).status !== 200);
  }

  console.log("\n— Not received today (note)");
  check("signed-out user cannot add a not-received note → 401", (await anon.post(`/api/loans/${loanId}/not-received`, { reason: "NOT_HOME" })).status === 401);
  check("collector B cannot note on A's loan → 404", (await colB.post(`/api/loans/${loanId}/not-received`, { reason: "NOT_HOME" })).status === 404);
  check("unknown reason → 400", (await colA.post(`/api/loans/${loanId}/not-received`, { reason: "THREATENED" })).status === 400);
  check("collector A notes 'not at home'", (await colA.post(`/api/loans/${loanId}/not-received`, { reason: "NOT_HOME", note: "Shop shut" })).status === 200);
  check("second note same day updates, not duplicates", (await colA.post(`/api/loans/${loanId}/not-received`, { reason: "PROMISED_LATER" })).status === 200
    && (await prisma.missedCollection.count({ where: { loanId } })) === 1);
  check("note is audited", (await prisma.auditLog.count({ where: { action: "COLLECTION_NOT_RECEIVED", entityId: loanId } })) === 2);
  check("undo removes the note", (await colA.req("DELETE", `/api/loans/${loanId}/not-received`)).status === 200 && (await prisma.missedCollection.count({ where: { loanId } })) === 0);

  console.log("\n— Daily collection");
  const key = randomUUID();
  const p1 = await colA.req("POST", "/api/payments", payForm({ loanId, amount: "240", paidOn: today(), method: "CASH", idempotencyKey: key }));
  check("collector A records ₹240 cash", p1.status === 200 && !!p1.data.receiptNo, p1.data);
  const replay = await colA.req("POST", "/api/payments", payForm({ loanId, amount: "240", paidOn: today(), method: "CASH", idempotencyKey: key }));
  check("same idempotency key replays, no duplicate", replay.data.replayed === true && replay.data.id === p1.data.id);
  check("same amount/date within 2 min → 409", (await colA.req("POST", "/api/payments", payForm({ loanId, amount: "240", paidOn: today(), method: "CASH", idempotencyKey: randomUUID() }))).status === 409);
  check("future date → 400", (await colA.req("POST", "/api/payments", payForm({ loanId, amount: "100", paidOn: dayOffset(2), method: "CASH", idempotencyKey: randomUUID() }))).status === 400);
  check("overpayment → 400", (await colA.req("POST", "/api/payments", payForm({ loanId, amount: "50000", paidOn: today(), method: "CASH", idempotencyKey: randomUUID() }))).status === 400);
  check("negative amount → 400", (await colA.req("POST", "/api/payments", payForm({ loanId, amount: "-5", paidOn: today(), method: "CASH", idempotencyKey: randomUUID() }))).status === 400);
  check("UPI without company account → 400", (await colA.req("POST", "/api/payments", payForm({ loanId, amount: "100", paidOn: dayOffset(-1), method: "UPI", referenceNo: `UPI${rnd(8)}`, idempotencyKey: randomUUID() }))).status === 400);
  const upiRef = `UPI${rnd(10)}`;
  check("UPI to company account accepted", (await colA.req("POST", "/api/payments", payForm({ loanId, amount: "240", paidOn: dayOffset(-1), method: "UPI", referenceNo: upiRef, companyAccountId: acc.id, idempotencyKey: randomUUID() }, true))).status === 200);
  check("reused UPI reference → 409", (await colA.req("POST", "/api/payments", payForm({ loanId, amount: "100", paidOn: dayOffset(-2), method: "UPI", referenceNo: upiRef, companyAccountId: acc.id, idempotencyKey: randomUUID() }, true))).status === 409);
  check("not-received note blocked once paid today → 400", (await colA.post(`/api/loans/${loanId}/not-received`, { reason: "NO_MONEY" })).status === 400);
  check("collector B cannot collect on A's loan → 404", (await colB.req("POST", "/api/payments", payForm({ loanId, amount: "10", paidOn: today(), method: "CASH", idempotencyKey: randomUUID() }))).status === 404);
  check("collector B cannot open A's receipt → 404", (await colB.get(`/api/receipts/${p1.data.id}`)).status === 404);

  console.log("\n— Cash handed over by collector");
  const colAUser = await prisma.user.findUniqueOrThrow({ where: { mobile: colAMobile } });
  const cashA = async () => {
    const got = await prisma.payment.aggregate({ where: { collectedById: colAUser.id, status: "CONFIRMED", method: "CASH", source: "COLLECTOR" }, _sum: { amountPaise: true } });
    const given = await prisma.cashHandover.aggregate({ where: { collectorId: colAUser.id }, _sum: { amountPaise: true } });
    return (got._sum.amountPaise ?? 0) - (given._sum.amountPaise ?? 0);
  };
  const inHand0 = await cashA();
  const hBase = { collectorId: colAUser.id, receivedOn: today(), method: "CASH" };
  check("collector cannot mark cash received → 403", (await colA.post("/api/handovers", { ...hBase, amount: 100, idempotencyKey: randomUUID() })).status === 403);
  check("cannot receive more than the collector holds → 400", (await admin.post("/api/handovers", { ...hBase, amount: inHand0 / 100 + 1, idempotencyKey: randomUUID() })).status === 400);
  check("handover date in future → 400", (await admin.post("/api/handovers", { ...hBase, receivedOn: dayOffset(1), amount: 10, idempotencyKey: randomUUID() })).status === 400);
  check("UPI handover without reference → 400", (await admin.post("/api/handovers", { ...hBase, method: "UPI", amount: 10, idempotencyKey: randomUUID() })).status === 400);
  const hKey = randomUUID();
  const h1 = await admin.post("/api/handovers", { ...hBase, amount: 100, note: "Evening deposit", idempotencyKey: hKey });
  check("admin marks ₹100 cash received from collector A", h1.status === 200 && (await cashA()) === inHand0 - 10_000, h1.data);
  check("same handover replayed, not doubled", (await admin.post("/api/handovers", { ...hBase, amount: 100, idempotencyKey: hKey })).data.replayed === true && (await cashA()) === inHand0 - 10_000);
  check("handover is audited", (await prisma.auditLog.count({ where: { action: "CASH_HANDOVER_RECEIVED", entityId: h1.data.id } })) === 1);
  check("collector A sees own handover", (await colA.get("/api/handovers")).data.handovers.some((h: { id: string }) => h.id === h1.data.id));
  check("collector B cannot see A's handovers", !(await colB.get("/api/handovers")).data.handovers.some((h: { id: string }) => h.id === h1.data.id));

  console.log("\n— Database guards (no data loss)");
  const rejects = async (fn: () => Promise<unknown>) => { try { await fn(); return false; } catch { return true; } };
  const anyPay = await prisma.payment.findFirstOrThrow();
  check("payments cannot be deleted, even by direct SQL", await rejects(() => prisma.$executeRawUnsafe(`DELETE FROM "Payment" WHERE id = '${anyPay.id}'`)) && !!(await prisma.payment.findUnique({ where: { id: anyPay.id } })));
  check("cash handover cannot be edited", await rejects(() => prisma.cashHandover.update({ where: { id: h1.data.id }, data: { amountPaise: 1 } })));
  check("cash handover cannot be deleted", await rejects(() => prisma.cashHandover.delete({ where: { id: h1.data.id } })));
  check("zero payment rejected by database", await rejects(() => prisma.$executeRawUnsafe(`UPDATE "Payment" SET "amountPaise" = 0 WHERE id = '${anyPay.id}'`)));

  console.log("\n— Admin edits earlier days");
  check("collector cannot note an earlier day → 403", (await colA.post(`/api/loans/${loanId}/not-received`, { reason: "NOT_HOME", day: dayOffset(-2) })).status === 403);
  check("admin cannot note before disbursement → 400", (await admin.post(`/api/loans/${loanId}/not-received`, { reason: "NOT_HOME", day: dayOffset(-5) })).status === 400);
  check("admin cannot note a future day → 400", (await admin.post(`/api/loans/${loanId}/not-received`, { reason: "NOT_HOME", day: dayOffset(1) })).status === 400);
  check("admin notes an earlier day as not received", (await admin.post(`/api/loans/${loanId}/not-received`, { reason: "SHOP_CLOSED", day: dayOffset(-2) })).status === 200);
  check("admin undoes the earlier-day note", (await admin.req("DELETE", `/api/loans/${loanId}/not-received?day=${dayOffset(-2)}`)).status === 200 && (await prisma.missedCollection.count({ where: { loanId } })) === 0);
  check("collector cannot change a payment date → 403", (await colA.post(`/api/payments/${p1.data.id}/date`, { paidOn: dayOffset(-2), reason: "wrong day" })).status === 403);
  check("payment date change needs a reason → 400", (await admin.post(`/api/payments/${p1.data.id}/date`, { paidOn: dayOffset(-2) })).status === 400);
  check("payment date cannot be in the future → 400", (await admin.post(`/api/payments/${p1.data.id}/date`, { paidOn: dayOffset(1), reason: "wrong day" })).status === 400);
  check("payment date cannot be before disbursement → 400", (await admin.post(`/api/payments/${p1.data.id}/date`, { paidOn: dayOffset(-5), reason: "wrong day" })).status === 400);
  const moved = await admin.post(`/api/payments/${p1.data.id}/date`, { paidOn: dayOffset(-2), reason: "Entered on wrong day" });
  const movedRow = await prisma.payment.findUnique({ where: { id: p1.data.id } });
  check("admin moves a payment to an earlier day", moved.status === 200 && movedRow?.paidOn.toISOString() === new Date(`${dayOffset(-2)}T00:00:00+05:30`).toISOString(), moved.data);
  check("date change is audited with old and new date", (await prisma.auditLog.count({ where: { action: "PAYMENT_DATE_CHANGE", entityId: p1.data.id } })) === 1);
  check("admin moves it back to today", (await admin.post(`/api/payments/${p1.data.id}/date`, { paidOn: today(), reason: "Undo test" })).status === 200);

  console.log("\n— Customer portal (password login)");
  const CUST_PW = "Ledger2026x";
  check("customer without a password cannot log in → 401", (await anon.post("/api/auth/customer/login", { mobile: custMobile, password: CUST_PW })).status === 401);
  check("collector B cannot issue a code for A's customer → 404", (await colB.post(`/api/customers/${customerId}/login-setup`)).status === 404);
  const firstCode = await colA.post(`/api/customers/${customerId}/login-setup`);
  const setup = await colA.post(`/api/customers/${customerId}/login-setup`);
  check("collector A issues a setup code (XXXX-XXXX)", setup.status === 200 && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(setup.data.code ?? ""), setup.data);
  const setupRow = await prisma.otpChallenge.findFirst({ where: { mobile: custMobile, purpose: "CUSTOMER_LOGIN_SETUP" }, orderBy: { createdAt: "desc" } });
  check("setup code is stored only as a hash", !!setupRow && !setupRow.codeHash.includes(String(setup.data.code).replace("-", "")));
  check("an older setup code stops working", (await anon.post("/api/auth/customer/setup", { mobile: custMobile, code: firstCode.data.code, password: CUST_PW })).status === 400);
  check("wrong setup code → 400", (await anon.post("/api/auth/customer/setup", { mobile: custMobile, code: "ZZZZ-ZZZZ", password: CUST_PW })).status === 400);
  check("weak password (no number) rejected → 400", (await anon.post("/api/auth/customer/setup", { mobile: custMobile, code: setup.data.code, password: "onlyletters" })).status === 400);
  check("common password rejected → 400", (await anon.post("/api/auth/customer/setup", { mobile: custMobile, code: setup.data.code, password: "Password123" })).status === 400);
  check("password containing the mobile rejected → 400", (await anon.post("/api/auth/customer/setup", { mobile: custMobile, code: setup.data.code, password: `x${custMobile}` })).status === 400);
  check("customer sets own password with the code", (await cust.post("/api/auth/customer/setup", { mobile: custMobile, code: String(setup.data.code).toLowerCase(), password: CUST_PW })).status === 200 && (await cust.get("/api/auth/me")).status === 200);
  check("setup code cannot be reused → 400", (await anon.post("/api/auth/customer/setup", { mobile: custMobile, code: setup.data.code, password: "Another2026x" })).status === 400);
  check("customer cannot issue setup codes → 403", (await cust.post(`/api/customers/${customerId}/login-setup`)).status === 403);
  const pwAudit = await prisma.auditLog.findFirst({ where: { action: "PASSWORD_SET", entityType: "User" }, orderBy: { createdAt: "desc" } });
  check("password set is audited without the password", !!pwAudit && !JSON.stringify(pwAudit).includes(CUST_PW));
  const wrongPw = await anon.post("/api/auth/customer/login", { mobile: custMobile, password: "Wrong2026x" });
  const unknownPw = await anon.post("/api/auth/customer/login", { mobile: mobile(), password: "Wrong2026x" });
  check("wrong password → 401", wrongPw.status === 401);
  check("unknown mobile gets the same answer (no enumeration)", unknownPw.status === 401 && unknownPw.data.error === wrongPw.data.error);
  const custB = new Client();
  check("customer password login", (await custB.post("/api/auth/customer/login", { mobile: custMobile, password: CUST_PW })).status === 200 && (await custB.get("/api/auth/me")).status === 200);
  check("change password needs the current one → 400", (await custB.post("/api/auth/customer/password", { current: "Wrong2026x", password: "Newer2026x" })).status === 400);
  check("collector cannot use customer password change → 403", (await colA.post("/api/auth/customer/password", { current: "x", password: "Newer2026x" })).status === 403);
  check("customer changes password", (await custB.post("/api/auth/customer/password", { current: CUST_PW, password: "Newer2026x" })).status === 200 && (await custB.get("/api/auth/me")).status === 200);
  check("changing password signs out other devices", (await cust.get("/api/auth/me")).status === 401);
  check("old password no longer works → 401", (await anon.post("/api/auth/customer/login", { mobile: custMobile, password: CUST_PW })).status === 401);
  check("new password works", (await cust.post("/api/auth/customer/login", { mobile: custMobile, password: "Newer2026x" })).status === 200);

  console.log("\n— Google sign-in");
  const gStart = await fetch(BASE + "/api/auth/google/start?mode=login", { redirect: "manual" });
  check("Google not configured → back to login with a notice", gStart.status >= 300 && gStart.status < 400 && /reason=google_unavailable/.test(gStart.headers.get("location") ?? ""), gStart.headers.get("location"));
  const gCb = await fetch(BASE + "/api/auth/google/callback?state=forged&code=forged", { redirect: "manual" });
  check("forged Google callback (no flow cookie) is refused", /reason=google_failed/.test(gCb.headers.get("location") ?? "") && !(gCb.headers.get("set-cookie") ?? "").includes("lm_session=") , gCb.headers.get("location"));
  check("collector cannot unlink Google → 403", (await colA.post("/api/auth/google/unlink")).status === 403);
  check("customer can unlink Google (no-op) → 200", (await cust.post("/api/auth/google/unlink")).status === 200);
  const { checkIdTokenClaims } = await import("../src/lib/google-claims");
  const good = { iss: "https://accounts.google.com", aud: "cid", sub: "123", nonce: "n1", exp: 2_000, iat: 1_000, email: "a@b.c", email_verified: true };
  const exp = { clientId: "cid", nonce: "n1", nowSec: 1_500 };
  check("ID token: valid claims accepted", checkIdTokenClaims(good, exp)?.sub === "123");
  check("ID token: wrong audience refused", checkIdTokenClaims({ ...good, aud: "evil" }, exp) === null);
  check("ID token: wrong issuer refused", checkIdTokenClaims({ ...good, iss: "https://evil.example" }, exp) === null);
  check("ID token: wrong nonce (replay) refused", checkIdTokenClaims({ ...good, nonce: "n2" }, exp) === null);
  check("ID token: expired refused", checkIdTokenClaims({ ...good, exp: 1_000 }, exp) === null);
  const gUser = await prisma.user.findUnique({ where: { mobile: custMobile } });
  await prisma.user.update({ where: { id: gUser!.id }, data: { googleSub: "e2e-sub-" + rnd(6) } });
  const status = await admin.get(`/api/customers/${customerId}`);
  check("staff can't read Google id via customer API", !JSON.stringify(status.data).includes("e2e-sub-"));
  await prisma.user.update({ where: { id: gUser!.id }, data: { googleSub: null } });
  const myLoan = await cust.get(`/api/loans/${loanId}`);
  check("customer sees updated balance (paid ₹480, outstanding ₹11,520)", myLoan.data.loan?.ledger.paidPaise === 48_000 && myLoan.data.loan.ledger.outstandingPaise === 1_152_000, myLoan.data.loan?.ledger);
  check("customer doesn't get review checklist / income", myLoan.data.loan.reviewChecklist === null && myLoan.data.loan.monthlyIncomePaise === null);
  check("customer can open own receipt", (await cust.get(`/api/receipts/${p1.data.id}`)).status === 200);
  const otherLoan = await prisma.loan.findFirst({ where: { id: { not: loanId } } });
  if (otherLoan) check("customer cannot read another customer's loan → 404", (await cust.get(`/api/loans/${otherLoan.id}`)).status === 404);
  check("customer cannot list customers → 403", (await cust.get("/api/customers")).status === 403);
  check("customer cannot read audit log → 403", (await cust.get("/api/audit")).status === 403);
  check("customer cannot record confirmed payments → 403", (await cust.req("POST", "/api/payments", payForm({ loanId, amount: "10", paidOn: today(), method: "CASH", idempotencyKey: randomUUID() }))).status === 403);
  const custDocs = await cust.get(`/api/documents?customerId=${customerId}`);
  check("customer gets no URL for own Aadhaar scan either", custDocs.data.documents.find((d: any) => d.type === "AADHAAR")?.url === null);
  check("customer doesn't get APR", myLoan.data.loan.aprBps === null && (await admin.get(`/api/loans/${loanId}`)).data.loan.aprBps !== null);

  const custLoanDocs = (await cust.get(`/api/documents?loanId=${loanId}`)).data.documents ?? [];
  check("customer doesn't see staff-only loan attachments", !custLoanDocs.some((d: any) => d.type === "LOAN_ATTACHMENT"));
  const custAttForm = new FormData(); custAttForm.set("file", new File([PNG], "x.png", { type: "image/png" }));
  check("customer cannot add loan attachments → 403", (await cust.req("POST", `/api/loans/${loanId}/attachments`, custAttForm)).status === 403);

  console.log("\n— Upload requests (customer uploads only when asked)");
  check("customer cannot send payment proof without a request → 400/403", [400, 403].includes((await cust.req("POST", "/api/payments/customer-proof", payForm({ loanId, amount: "240", paidOn: today(), method: "UPI", referenceNo: `CUPI${rnd(9)}`, idempotencyKey: randomUUID() }, true))).status));
  check("customer cannot create an upload request → 403", (await cust.post("/api/upload-requests", { customerId, kind: "DOCUMENT", docType: "PAN" })).status === 403);
  check("other collector cannot ask this customer → 404", (await colB.post("/api/upload-requests", { customerId, kind: "DOCUMENT", docType: "PAN" })).status === 404);
  const docReq = await colA.post("/api/upload-requests", { customerId, kind: "DOCUMENT", docType: "PAN", message: "Please send PAN card" });
  check("collector asks customer for PAN", docReq.status === 200, docReq.data);
  check("asking for the same thing twice → 409", (await colA.post("/api/upload-requests", { customerId, kind: "DOCUMENT", docType: "PAN" })).status === 409);
  check("payment-proof request needs a loan → 400", (await admin.post("/api/upload-requests", { customerId, kind: "PAYMENT_PROOF" })).status === 400);
  const proofReq = await admin.post("/api/upload-requests", { customerId, kind: "PAYMENT_PROOF", loanId });
  check("admin asks customer for payment proof", proofReq.status === 200, proofReq.data);
  const myReqs = (await cust.get("/api/upload-requests")).data.requests;
  check("customer sees both open requests", myReqs.length === 2 && myReqs.some((r: any) => r.id === docReq.data.id));
  check("other customer's request page is not reachable by staff of another collector", (await colB.get(`/api/upload-requests?customerId=${customerId}`)).status === 404);
  const docForm = new FormData(); docForm.set("file", new File([PNG], "pan.png", { type: "image/png" }));
  const up = await cust.req("POST", `/api/upload-requests/${docReq.data.id}/document`, docForm);
  check("customer uploads the requested PAN", up.status === 200, up.data);
  check("request closed and PAN saved for customer", (await prisma.uploadRequest.findUniqueOrThrow({ where: { id: docReq.data.id } })).status === "DONE" && (await prisma.document.count({ where: { customerId, type: "PAN", id: up.data.id } })) === 1);
  const docForm2 = new FormData(); docForm2.set("file", new File([PNG], "pan.png", { type: "image/png" }));
  check("same request cannot be used twice → 404", (await cust.req("POST", `/api/upload-requests/${docReq.data.id}/document`, docForm2)).status === 404);
  const cancelReq = await colA.post("/api/upload-requests", { customerId, kind: "DOCUMENT", docType: "CANCELLED_CHEQUE" });
  check("collector cancels a request", (await colA.req("DELETE", `/api/upload-requests/${cancelReq.data.id}`)).status === 200);
  const docForm3 = new FormData(); docForm3.set("file", new File([PNG], "c.png", { type: "image/png" }));
  check("customer cannot upload to a cancelled request → 404", (await cust.req("POST", `/api/upload-requests/${cancelReq.data.id}/document`, docForm3)).status === 404);
  check("upload requests are audited", (await prisma.auditLog.count({ where: { entityId: { in: [docReq.data.id, cancelReq.data.id] }, action: { in: ["UPLOAD_REQUEST_CREATE", "UPLOAD_REQUEST_DONE", "UPLOAD_REQUEST_CANCEL"] } } })) === 4);
  const proof = await cust.req("POST", "/api/payments/customer-proof", payForm({ loanId, requestId: proofReq.data.id, amount: "240", paidOn: today(), method: "UPI", referenceNo: `CUPI${rnd(9)}`, idempotencyKey: randomUUID() }, true));
  check("requested payment proof closes the request", (await prisma.uploadRequest.findUniqueOrThrow({ where: { id: proofReq.data.id } })).status === "DONE");
  check("customer uploads payment proof (pending)", proof.status === 200, proof.data);
  check("pending proof not counted yet", (await cust.get(`/api/loans/${loanId}`)).data.loan.ledger.paidPaise === 48_000);
  check("admin confirms customer proof", (await admin.post(`/api/payments/${proof.data.id}/review`, { action: "CONFIRM" })).status === 200);
  check("balance updated after confirmation", (await cust.get(`/api/loans/${loanId}`)).data.loan.ledger.paidPaise === 72_000);
  {
    // Two payments submitted at the same moment that together exceed the balance: exactly one may succeed.
    const loanNow = await (async () => { const db = new PrismaClient(); const l = await db.loan.findUniqueOrThrow({ where: { id: loanId }, select: { totalPayablePaise: true } }); const agg = await db.payment.aggregate({ where: { loanId, status: "CONFIRMED" }, _sum: { amountPaise: true } }); await db.$disconnect(); return (l.totalPayablePaise ?? 0) - (agg._sum.amountPaise ?? 0); })();
    const half = Math.floor(loanNow / 2 / 100) + 1; // each ≤ balance, together > balance (rupees)
    const results = await Promise.all([
      colA.req("POST", "/api/payments", payForm({ loanId, amount: String(half), paidOn: dayOffset(-3), method: "CASH", idempotencyKey: randomUUID() })),
      colA.req("POST", "/api/payments", payForm({ loanId, amount: String(half + 1), paidOn: dayOffset(-4), method: "CASH", idempotencyKey: randomUUID() })),
    ]);
    const ok = results.filter((r) => r.status === 200).length;
    check("concurrent payments can't overpay (exactly one accepted)", ok === 1 && results.some((r) => r.status === 400), results.map((r) => r.status));
  }
  check("grievance submitted", (await cust.post("/api/grievances", { subject: "Receipt query", message: "Please share last week's receipts." })).status === 200);

  console.log("\n— Admin-only operations & audit");
  check("collector cannot reveal Aadhaar → 403", (await colA.post(`/api/customers/${customerId}/reveal`, { field: "aadhaar", reason: "testing reveal" })).status === 403);
  const rev = await admin.post(`/api/customers/${customerId}/reveal`, { field: "aadhaar", reason: "KYC re-verification" });
  check("admin reveal returns full Aadhaar", rev.data.value === aad);
  const revealLog = await prisma.auditLog.findFirst({ where: { action: "SENSITIVE_REVEAL", entityId: customerId } });
  check("reveal is audited without the value", !!revealLog && !revealLog.newValues?.includes(aad));
  const leaked = await prisma.auditLog.count({ where: { OR: [{ newValues: { contains: aad } }, { oldValues: { contains: aad } }] } });
  check("audit log never contains raw Aadhaar", leaked === 0);
  check("CSV export works for admin", (await admin.get(`/api/reports/daily?format=csv&date=${today()}`)).status === 200);
  check("CSV export denied for collector", (await colA.get(`/api/reports/daily?format=csv&date=${today()}`)).status === 400);
  const verify = await admin.get("/api/audit/verify");
  check("audit hash chain intact", verify.data.intact === true, verify.data);
  let blocked = false;
  try { await prisma.$executeRawUnsafe(`UPDATE "AuditLog" SET action = 'TAMPERED' WHERE seq = 1`); } catch { blocked = true; }
  check("DB trigger blocks audit UPDATE", blocked);
  blocked = false;
  try { await prisma.$executeRawUnsafe(`DELETE FROM "AuditLog" WHERE seq = 1`); } catch { blocked = true; }
  check("DB trigger blocks audit DELETE", blocked);

  console.log("\n— Session & rate limiting");
  const caId = (await prisma.user.findUnique({ where: { mobile: colAMobile } }))!.id;
  check("admin blocks collector A", (await admin.patch(`/api/collectors/${caId}`, { status: "DISABLED" })).status === 200);
  check("blocked collector's session is revoked → 401", (await colA.get("/api/customers")).status === 401);
  const rlMobile = mobile();
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) statuses.push((await anon.post("/api/auth/customer/login", { mobile: rlMobile, password: "Wrong2026x" })).status);
  check("password attempts rate-limited per mobile (11th → 429)", statuses[10] === 429, statuses);
  // Earlier checks used this mobile; reset its attempt counter (test DB) so the lockout itself is what we observe.
  await prisma.rateLimit.deleteMany({ where: { key: { contains: custMobile } } });
  const lockStatuses: number[] = [];
  for (let i = 0; i < 6; i++) lockStatuses.push((await anon.post("/api/auth/customer/login", { mobile: custMobile, password: "Wrong2026x" })).status);
  check("5 wrong passwords lock the account (6th → 423)", lockStatuses[5] === 423, lockStatuses);
  check("locked account refuses even the right password → 423", (await anon.post("/api/auth/customer/login", { mobile: custMobile, password: "Newer2026x" })).status === 423);
  check("logout", (await cust.post("/api/auth/logout")).status === 200 && (await cust.get("/api/auth/me")).status === 401);

  const pageRes = await fetch(BASE + "/login");
  check("CSP header with nonce on pages", /nonce-/.test(pageRes.headers.get("content-security-policy") ?? ""));
  check("X-Frame-Options DENY", pageRes.headers.get("x-frame-options") === "DENY");

  await prisma.$disconnect();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
