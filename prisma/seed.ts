// Seeds a small dev dataset: one admin, one collector, one customer (with one active daily loan) and company accounts.
// Run: npm run db:seed   (development only unless SEED_* passwords are supplied)
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/db";
import { createCustomer } from "../src/lib/services/customers";
import { uploadKycDocument } from "../src/lib/services/documents";
import { createApplication, decideApplication, disburseLoan, submitApplication } from "../src/lib/services/loans";
import { recordPayment } from "../src/lib/services/payments";
import { istDateKey } from "../src/lib/money";
import type { Actor } from "../src/lib/auth-types";

const isProd = process.env.NODE_ENV === "production";
// Dev-only defaults. In production you must pass strong passwords via env.
const CUSTOMER_DEV_PASSWORD = process.env.SEED_CUSTOMER_PASSWORD ?? (isProd ? "" : "Customer@Dev123");
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? (isProd ? "" : "Admin@Dev12345");
const COLLECTOR_PASSWORD = process.env.SEED_COLLECTOR_PASSWORD ?? (isProd ? "" : "Collector@Dev123");

// 1x1 PNG used as a placeholder document in demo data.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const demoFile = (name: string) => new File([PNG], name, { type: "image/png" });

async function main() {
  if (!ADMIN_PASSWORD || !COLLECTOR_PASSWORD) throw new Error("Set SEED_ADMIN_PASSWORD and SEED_COLLECTOR_PASSWORD");
  if (await prisma.user.findFirst({ where: { role: "ADMIN" } })) {
    console.log("Already seeded — skipping.");
    return;
  }
  const admin = await prisma.user.create({
    data: { role: "ADMIN", name: "Admin", mobile: "9000000001", email: "admin@example.com", passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12) },
  });
  const colHash = await bcrypt.hash(COLLECTOR_PASSWORD, 12);
  const ramesh = await prisma.user.create({ data: { role: "COLLECTOR", name: "Ramesh Kumar", mobile: "9000000002", email: "ramesh@example.com", passwordHash: colHash } });
  const account = await prisma.companyAccount.create({ data: { label: "Company Current A/c (HDFC)", type: "BANK", accountMasked: "XXXXXX4321" } });
  await prisma.companyAccount.create({ data: { label: "Company UPI", type: "UPI", accountMasked: "loans.company@hdfcbank" } });

  const adminActor: Actor = { user: { id: admin.id, role: "ADMIN", name: admin.name, mobile: admin.mobile, customerId: null }, ip: "seed" };
  const colActor: Actor = { user: { id: ramesh.id, role: "COLLECTOR", name: ramesh.name, mobile: ramesh.mobile, customerId: null }, ip: "seed" };

  // Demo customer through the real service layer (validates, encrypts, audits).
  const cust = await createCustomer(colActor, {
    name: "Mohan Lal", mobile: "9876543210", address: "Shop 12, Sadar Bazaar", pincode: "302001", district: "Jaipur", state: "Rajasthan", age: 42, occupation: "Vegetable vendor", shopName: "Mohan Sabzi Bhandar",
    aadhaar: "234567890124", bankAccount: "123456789012", bankIfsc: "HDFC0001234", bankName: "HDFC Bank",
  });
  for (const type of ["PHOTO", "AADHAAR", "AADHAAR_BACK", "PAN"] as const) {
    await uploadKycDocument(colActor, { type, customerId: cust.id }, demoFile(`${type.toLowerCase()}.png`));
  }
  // Dev-only login password for the demo customer (real customers set their own with a setup code).
  if (CUSTOMER_DEV_PASSWORD) await prisma.user.update({ where: { customerId: cust.id }, data: { passwordHash: await bcrypt.hash(CUSTOMER_DEV_PASSWORD, 12) } });
  const loan = await createApplication(colActor, { customerId: cust.id, requestedAmount: 2_000_000, totalToCollect: 2_400_000, frequency: "DAILY", requestedInstalments: 100, processingFee: 20_000, skipSundays: false, purpose: "Working capital for vegetable stall" });
  await submitApplication(colActor, loan.id);
  await decideApplication(adminActor, loan.id, {
    decision: "APPROVE", reason: "KYC verified, steady business income",
    checklist: { kyc: true, affordability: true, documents: true, fraud: true },
    terms: { principal: 2_000_000, totalToCollect: 2_400_000, processingFee: 20_000, frequency: "DAILY", instalmentCount: 100, skipSundays: false },
  });
  const day = (n: number) => istDateKey(new Date(Date.now() + n * 86_400_000));
  await disburseLoan(adminActor, loan.id, {
    parts: [{ amount: 1_980_000, mode: "BANK_TRANSFER", reference: `UTRDEMO${Date.now()}`, companyAccountId: account.id }], disbursedOn: day(-6), firstDueDate: day(-5),
  }, [demoFile("disbursement.png")]);
  for (const n of [-5, -4, -3]) {
    await recordPayment(colActor, { loanId: loan.id, amount: 24_000, paidOn: day(n), method: "CASH", idempotencyKey: randomUUID(), referenceNo: undefined, bookReceiptNo: undefined, note: undefined });
    await new Promise((r) => setTimeout(r, 5));
  }
  console.log("Seed complete. Staff logins are documented in README.md (dev only).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
