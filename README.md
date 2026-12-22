# Loan Manager · लोन मैनेजर

**A secure, mobile-first loan management system for daily-collection lenders in India**, with separate apps for the admin, field collectors and customers, in Hindi and English.

![Next.js](https://img.shields.io/badge/Next.js_16-000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232a?logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169e1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_6-2d3748?logo=prisma&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_4-06b6d4?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/end--to--end_checks-187_passing-15803d)

<p align="center">
  <img src="docs/screenshots/admin-dashboard.png" alt="Admin dashboard" width="860">
</p>

## Why this project

Small lenders that collect money every day often run on paper registers and WhatsApp. That loses money, hides overdue loans and puts customers' Aadhaar and bank details at risk. Loan Manager replaces that with one system:

- **Collectors** register customers in the field, record daily payments and hand receipts over on the spot.
- **Admins** approve loans against a written policy, track every rupee, and see who is overdue and how much cash each collector is holding.
- **Customers** see their balance, schedule and receipts, and upload documents when asked.

It is built like a real fintech product: role-based access on every query, encrypted personal data, an append-only audit log, and money rules enforced in the database, not just in the UI.

## Highlights

- **Three role-based apps in one codebase:** Admin (desktop-first), Collector and Customer (mobile-first, thumb-friendly).
- **Bilingual UI:** every label in English and Hindi, switchable at any time.
- **Full loan lifecycle:** Draft → KYC Pending → Submitted → Approved / Rejected → Disbursed → Active / Overdue → Closed / Written Off. Statuses are derived from the ledger, never typed in.
- **Day-by-day collection book:** for each loan and day, paid and remaining, with one-tap **Received / Not received** plus a reason. Admin can correct past days and re-date a payment; both are audited.
- **Collector cash handover:** shows how much cash each collector is holding, and admin marks it received. You can't receive more than is held, and a handover can never be edited.
- **Smart customer onboarding:** pincode lookup fills district and state, an occupation list learns new entries, photos are compressed before upload, Aadhaar is checksum-validated, and KYC rules are configurable per customer.
- **Upload requests:** staff ask a customer for a document or payment proof. The customer gets a login popup and a dashboard banner, and can upload only what was asked for.
- **Security by design:** AES-256-GCM encryption for Aadhaar, PAN, bank details and every uploaded file; masked values; signed, expiring file links; rate limits, account lockout, CSRF protection and a nonce-based CSP.
- **Tamper-evident audit log:** append-only (enforced by database triggers), hash-chained, with an integrity check on screen.
- **No data loss:** payments can't be deleted (database trigger), every money change runs in a transaction with row locks and idempotency keys, plus a data health check and backups.
- **Tested end to end:** 187 automated HTTP checks cover the whole workflow and the access-control rules, run against a separate test database.

## Screenshots

> All screenshots use the built-in demo data (`npm run db:seed`). No real customers.

| Admin dashboard | Running loans |
|---|---|
| ![Admin dashboard: cash from collectors, KPI cards, today's instalments](docs/screenshots/admin-dashboard.png) | ![Running loans with paid, left and today's status](docs/screenshots/admin-running-loans.png) |

| Loan details, day by day | Tamper-evident audit log |
|---|---|
| ![Loan detail with day-by-day paid and remaining](docs/screenshots/admin-loan-detail.png) | ![Audit log with integrity check](docs/screenshots/admin-audit-log.png) |

| Collector cash handover | Login |
|---|---|
| ![Cash held by each collector, with Mark received](docs/screenshots/admin-collector-cash.png) | ![Staff and customer login](docs/screenshots/login.png) |

**On the phone (collector and customer apps)**

| Collector: today | Collector: new customer | Customer: upload request | Customer: my loan |
|---|---|---|---|
| <img src="docs/screenshots/collector-home-mobile.png" width="200" alt="Collector home"> | <img src="docs/screenshots/collector-new-customer-mobile.png" width="200" alt="New customer form"> | <img src="docs/screenshots/customer-popup-mobile.png" width="200" alt="Customer upload request popup"> | <img src="docs/screenshots/customer-dashboard-mobile.png" width="200" alt="Customer dashboard"> |

## What each role can do

| Admin | Collector | Customer |
|---|---|---|
| Dashboard: cash from collectors, today's instalments, KPIs, items needing attention | "Today" list of visits and money to collect | Balance, next due date, paid so far |
| Review KYC, approve or reject loans with a reason, set terms within policy | Register customers with photo and Aadhaar (front/back), compressed on the phone | Full schedule, payment history and receipts |
| Record disbursement from a company account, with proof | Submit loan applications for approval | Upload a document or payment proof when asked |
| Running loans by day, mark received or not, re-date payments | Record cash/UPI/bank repayments and issue receipts | Grievance / help path |
| Mark cash received from collectors | See own cash still to hand over | Sign in with mobile + password, or Google |
| Reports, collector performance, audit log, users, company accounts | Only their own customers; no ID documents, no full numbers | Only their own data |

## Architecture

```
Browser (React 19 server + client components, Tailwind 4)
   │
   ▼
Next.js 16 App Router
   ├─ src/app/{admin,collector,customer}/   role-specific pages (server-rendered, role checked in layout)
   ├─ src/app/api/**/route.ts                thin REST handlers: authed([roles]) → Zod schema → one service call
   └─ src/proxy.ts                           CSP nonce + security headers
   │
   ▼
src/lib/services/*        ALL business rules: scoped queries, $transaction + audit() in the same transaction
src/lib/{access,audit,crypto,ledger,daybook,policy,loan-calc}.ts   security and money core
   │
   ▼
PostgreSQL (Prisma 6)     triggers: audit log append-only, payments undeletable, cash handovers immutable
Encrypted file store      AES-256-GCM, served only through signed, user-bound URLs
```

Engineering decisions worth noting:

- **Rules live only in services.** Routes and pages never touch the database directly, so access rules can't be forgotten in one place.
- **Every query is scoped.** Customer, loan and payment queries are always combined with `customerScope / loanScope / paymentScope(user)`. Asking for an ID outside your scope returns 404, so nothing can be found by guessing IDs.
- **Money is integer paise**, and the ledger is **derived, never stored** (FIFO allocation), so balances can't drift out of sync with payments.
- **Concurrency-safe payments:** `SELECT … FOR UPDATE` on the loan, an overpayment check in the same transaction, idempotency keys and unique receipt/UTR numbers.
- Design notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/FLOWS.md](docs/FLOWS.md).

## Security design

| Area | Implementation |
|---|---|
| Authorization | Every API route declares allowed roles (`src/lib/api.ts`), **and** every query is scoped by `customerScope / loanScope / paymentScope` (`src/lib/access.ts`). Out-of-scope IDs return 404, so records can't be found by guessing IDs in URLs or API calls. |
| Minimum data | Collectors get a reduced customer view (no Aadhaar, PAN or bank details) and can't open ID documents. Customers never see review notes, APR workings or other people's data, and can upload files only when staff ask for them. |
| Authentication | No SMS/OTP. Staff: bcrypt (cost 12) password with strong-password rules. Customers: mobile + self-chosen password (bcrypt; 8+ characters with a letter and a number, common passwords and the mobile number rejected), set via a staff-issued one-time setup code (8 characters, HMAC-hashed, 72 h, 5 attempts, single use, audited). Optional Google sign-in (OpenID Connect code flow with PKCE, state and nonce; ID token audience/issuer/expiry/nonce checked) works only for a Google account the customer linked while signed in, matched by Google's account id, never by email. Accounts lock for 15 min after 5 wrong passwords; attempts are rate-limited per IP and per mobile. Unknown mobiles get the same response, so accounts can't be enumerated. Setting or changing a password signs out all other devices. |
| Sessions | 256-bit random token in an `HttpOnly`, `SameSite=Lax`, `Secure` (prod, `__Host-` prefix) cookie. Only the SHA-256 of the token is stored. Sessions have absolute and idle expiry. Disabling a user or resetting a password revokes their sessions immediately. |
| Rate limiting | DB-backed limits on staff login, customer password login and setup, Google sign-in starts, setup-code issuing, reveals, proof uploads and grievances. |
| CSRF | State-changing requests must have an `Origin` that matches the host. |
| Encryption at rest | Aadhaar, PAN and bank account are AES-256-GCM encrypted. Only the last 4 digits are kept for masking, plus an HMAC of Aadhaar for duplicate/fraud detection. Uploaded files are AES-256-GCM encrypted on disk. |
| Documents | Stored outside `public/` with random names. The type is checked from magic bytes (JPG/PNG/WEBP/PDF, 5 MB). They're served only through `/api/files/[id]` with a 5-minute HMAC-signed URL bound to the user, after re-checking ownership and the document-type policy. Every view is audited. |
| Sensitive reveal | Only admins can see a full Aadhaar/PAN/account number. They must give a reason, the reveal is audited without the value, and the value auto-hides after 30 s. |
| Audit log | Append-only, enforced by DB triggers that block UPDATE/DELETE. Entries are hash-chained, with integrity verification on the audit page. Each entry records actor, role, IP, user agent and old/new values, with sensitive fields redacted. |
| Payments | Payment rows can never be deleted (DB trigger) and amounts must be positive (DB CHECK). Amounts are validated on the server in integer paise. Protections: idempotency key (double-tap safe), unique receipt / UTR / receipt-book numbers, a 2-minute same-amount duplicate guard, an overpayment check inside the transaction, no future dates, and non-cash payments only into active company accounts. |
| Headers | Nonce-based CSP (`src/proxy.ts`), `X-Frame-Options: DENY`, `nosniff`, HSTS (prod), strict Referrer/Permissions policies. |
| Non-coercive | No contact-list access, no bulk messaging, and no public sharing. Collectors see a courtesy reminder. Customers have a grievance path with contact details. |

## Quick start

Needs Node.js 20+ and PostgreSQL 15+.

```powershell
npm install
npm run keys            # prints ENCRYPTION_KEY, HMAC_KEY, URL_SIGNING_KEY -> put them in .env (copy .env.example)
# set DATABASE_URL in .env (role loan_app, database loan_management, a strong password of your choice)
npm run db:setup        # one-time: creates that role + database in local PostgreSQL
npm run db:deploy       # applies migrations, incl. the audit-log and money-guard triggers
npm run db:seed         # demo data: 1 admin, 1 collector, 1 customer with an active daily loan
npm run dev             # http://localhost:3000
```

### Demo logins (seed data only, never use in production)

| Role | Login | Password |
|---|---|---|
| Admin | `admin@example.com` or `9000000001` | `Admin@Dev12345` |
| Collector | `9000000002` (Ramesh) | `Collector@Dev123` |
| Customer | mobile `9876543210` | `Customer@Dev123` |

There is no SMS/OTP. Staff log in with a password. Customers log in with their mobile number and a password they choose: staff tap **Generate setup code** on the customer's page and give the one-time code (valid 72 hours) to the customer, who sets a password under **First time or forgot password?**. Customers can also link **Google** from **Login & security** and then use **Continue with Google** (needs `APP_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).

### Useful commands

| Command | What it does |
|---|---|
| `npm run test:db` | Create or refresh the separate test database (`loan_management_test`) |
| `npm run dev:test` | Dev server on the test database (stop the normal one first) |
| `npm run test:e2e:testdb` | 187 end-to-end workflow and access-control checks against the test database |
| `npm run db:check` | Read-only data health check: audit chain, document files, loan totals, cash handovers, DB protections |
| `npm run db:backup` | Back up the dev database and uploaded documents into `./backups` |
| `npm run screenshots` | Recreate the README screenshots from the demo data (headless Chrome/Edge) |
| `npx tsc --noEmit` / `npm run build` | Type check / production build |

## Loan workflow

1. The collector registers the customer (Aadhaar, PAN and bank details encrypted) with photo and Aadhaar front and back.
2. The collector creates the loan application and submits it. Missing KYC → **KYC Pending**, otherwise **Submitted**.
3. The admin reviews KYC and affordability, ticks the checklist and sets the terms within the loan policy (`src/lib/policy.ts`). Approval or rejection is recorded with a reason. Totals, the instalment amount and the APR are calculated on the server.
4. The admin records the disbursement from a company account, with a UTR and proof. The repayment schedule is generated → **Disbursed**.
5. The collector records repayments (cash, UPI or bank) and a receipt is issued → **Active / Overdue / Closed**, derived from the ledger. Cash is later handed over to the admin, who marks it received.
6. The customer sees the balance, schedule, payments and receipts, uploads anything staff ask for, and can raise a grievance.

## Production checklist

- Product limits (amount, tenure, fee 0.5–2% up to ₹1,000, interest cap, optional APR cap) live in `src/lib/policy.ts` and apply to collector proposals and admin approvals. Set `maxAprBps` to your approved limit.
- Run migrations with a separate owner role and give the app role only DML rights; revoke UPDATE/DELETE/TRUNCATE on `AuditLog` from it (the triggers already block them). Use TLS (`sslmode=require`) for the database connection.
- Generate fresh keys and keep them in a secrets manager. Plan for key rotation (the ciphertext carries a `v1` version prefix).
- Serve only over HTTPS behind a proxy that sets `X-Forwarded-For` correctly.
- Put `UPLOAD_DIR` on encrypted, backed-up storage, or replace `src/lib/storage.ts` with a private S3/GCS bucket.
- Run `syncVisibleLoans` from a nightly job instead of on page load once the portfolio grows.
- Store Aadhaar only where it's legally permitted (Aadhaar Act / UIDAI rules). Otherwise leave the field empty and use other OVDs.
- Seed with `SEED_ADMIN_PASSWORD` / `SEED_COLLECTOR_PASSWORD`, then change the passwords.

## Project layout

```
prisma/              schema, migrations (incl. audit and money-guard triggers), seed
src/proxy.ts         CSP nonce and security headers
src/lib/             security core: env, crypto, session, api wrapper, access scopes, audit, rate limit, storage, validation, loan maths, ledger, day book
src/lib/services/    business logic (customers, loans, payments, collections, handovers, upload requests, documents, reports, admin, auth)
src/app/api/         REST endpoints (thin wrappers over services)
src/app/{admin,collector,customer}/   role-specific screens
src/components/      shared views and forms
scripts/             e2e tests, data check, backups, screenshots, production tooling
docs/                architecture, flows, production guide, screenshots
```

## Running it in production

See [docs/PRODUCTION.md](docs/PRODUCTION.md): self-hosted on a local network, HTTPS with your own certificate, a separate production database and keys, and daily verified backups. No online services needed.

## Author

Built by **Akash Verma** ([GitHub @lusifer65](https://github.com/lusifer65)). Open to full-stack / backend roles. Feel free to reach out through GitHub.
