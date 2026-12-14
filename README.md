# Loan Manager / लोन मैनेजर

A secure, mobile-first daily-collection loan management app with three roles (Admin, Collector, Customer) and Hindi + English labels.

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Prisma 6 + PostgreSQL, Tailwind CSS 4, Zod.

## Quick start (development)

```powershell
npm install
npm run keys            # prints ENCRYPTION_KEY, HMAC_KEY, URL_SIGNING_KEY -> put them in .env (copy .env.example)
# set DATABASE_URL in .env (role loan_app, database loan_management, a strong password of your choice)
npm run db:setup        # one-time: creates that role + database in local PostgreSQL (prompts for the postgres password)
npm run db:deploy       # applies migrations, incl. the audit-log immutability triggers
npm run db:seed         # small dataset: 1 admin, 1 collector, 1 customer with an active daily loan
npm run dev             # http://localhost:3000
npm run test:db         # create/refresh the separate e2e database (loan_management_test)
npm run dev:test        # dev server on the TEST database (stop the normal one first)
npm run test:e2e:testdb # end-to-end workflow + access-control checks against the test database
```

### Development logins (seed data only — never use in production)

| Role | Login | Password |
|---|---|---|
| Admin | `admin@example.com` or `9000000001` | `Admin@Dev12345` |
| Collector | `9000000002` (Ramesh) | `Collector@Dev123` |
| Customer | mobile `9876543210` | `Customer@Dev123` (dev seed only) |

There is no SMS/OTP. Staff log in with a password. Customers log in with their mobile number and a password they choose themselves: on the customer's page, staff tap **Generate setup code** and hand the one-time code (valid 72 hours) to the customer, who enters it under **First time or forgot password?** and sets a password. The same code flow resets a forgotten password.

Customers can also use **Continue with Google**, but only after they connect Google from **Login & security** on their home page while signed in. Google sign-in is off until you set `APP_URL`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (see `.env.example`).

## Workflow

1. Collector registers the customer (Aadhaar/PAN/bank encrypted) and uploads KYC documents.
2. Collector creates the loan application (Draft) and submits it. Missing KYC → **KYC Pending**, else **Submitted**.
3. Admin reviews KYC docs and an affordability estimate, ticks the 4-point checklist, and sets the terms within the loan policy (`src/lib/policy.ts`): amount, amount to collect, processing fee (0.5–2%), frequency (daily, weekly or one time), instalments / repay-after days. No late charges are levied. Approval or rejection is recorded with a reason. Total payable, instalment amount and effective APR are calculated on the server.
4. Admin records the disbursement from a **company account** with a UTR and proof upload. The repayment schedule is generated. → **Disbursed**
5. Collector records repayments (daily, weekly or the one-time payment) (cash / UPI / bank) and a receipt is generated. → **Active / Overdue / Closed** (status is derived from the ledger)
6. Customer logs in with mobile + password (or Google, once connected) and sees the balance, schedule, payment history and receipts. They can upload a payment proof, which counts only after staff confirm it, and raise grievances.

Statuses: Draft, KYC Pending, Submitted, Approved, Rejected, Disbursed, Active, Overdue, Closed, Written Off.

## Security design

| Area | Implementation |
|---|---|
| Authorization | Every API route declares allowed roles (`src/lib/api.ts`), **and** every query is scoped by `customerScope / loanScope / paymentScope` (`src/lib/access.ts`). Out-of-scope IDs return 404, so records can't be found by guessing IDs in URLs or API calls. |
| Minimum data | Collectors get a reduced customer view (no Aadhaar, PAN, bank or nominee details) and can't open ID documents. Customers never see review notes or other people's data. |
| Authentication | No SMS/OTP. Staff: bcrypt (cost 12) password with strong-password rules. Customers: mobile + self-chosen password (bcrypt; 8+ characters with a letter and a number, common passwords and the mobile number rejected), set via a staff-issued one-time setup code (8 characters, HMAC-hashed, 72 h, 5 attempts, single use, audited). Optional Google sign-in (OpenID Connect code flow with PKCE, state and nonce; ID token audience/issuer/expiry/nonce checked) works only for a Google account the customer linked while signed in, matched by Google's account id, never by email. Accounts lock for 15 min after 5 wrong passwords; attempts are rate-limited per IP and per mobile. Unknown mobiles get the same response, so accounts can't be enumerated. Setting or changing a password signs out all other devices. |
| Sessions | 256-bit random token in an `HttpOnly`, `SameSite=Lax`, `Secure` (prod, `__Host-` prefix) cookie. Only the SHA-256 of the token is stored. Sessions have absolute and idle expiry. Disabling a user or resetting a password revokes their sessions immediately. |
| Rate limiting | DB-backed limits on staff login, customer password login and setup, Google sign-in starts, setup-code issuing, reveals, proof uploads and grievances. |
| CSRF | State-changing requests must have an `Origin` that matches the host. |
| Encryption at rest | Aadhaar, PAN and bank account are AES-256-GCM encrypted. Only the last 4 digits are kept for masking, plus an HMAC of Aadhaar for duplicate/fraud detection. Uploaded files are AES-256-GCM encrypted on disk. |
| Documents | Stored outside `public/` with random names. The type is checked from magic bytes (JPG/PNG/WEBP/PDF, 5 MB). They're served only through `/api/files/[id]` with a 5-minute HMAC-signed URL bound to the user, after re-checking ownership and the document-type policy. Every view is audited. |
| Sensitive reveal | Only admins can see a full Aadhaar/PAN/account number. They must give a reason, the reveal is audited without the value, and the value auto-hides after 30 s. |
| Audit log | Append-only, enforced by DB triggers that block UPDATE/DELETE. Entries are hash-chained, with integrity verification on the audit page. Each entry records actor, role, IP, user agent and old/new values, with sensitive fields redacted. |
| Payments | Amounts are validated on the server in integer paise. Protections: idempotency key (double-tap safe), unique receipt / UTR / receipt-book numbers, a 2-minute same-amount duplicate guard, an overpayment check inside the transaction, no future dates, and non-cash payments only into active company accounts. |
| Headers | Nonce-based CSP (`src/proxy.ts`), `X-Frame-Options: DENY`, `nosniff`, HSTS (prod), strict Referrer/Permissions policies. |
| Non-coercive | No contact-list access, no bulk messaging, and no public sharing. Collectors see a courtesy reminder. Customers have a grievance path with contact details. |

## Production checklist

- Product limits (amount, tenure, fee 0.5–2%, interest cap, optional APR cap) live in `src/lib/policy.ts` and apply to collector proposals and admin approvals. Set `maxAprBps` to your approved limit.
- Run migrations with a separate owner role and give the app role only DML rights; revoke UPDATE/DELETE/TRUNCATE on `AuditLog` from it (the triggers already block them). Use TLS (`sslmode=require`) for the database connection.
- Generate fresh keys and keep them in a secrets manager. Plan for key rotation (the ciphertext carries a `v1` version prefix).
- Serve only over HTTPS behind a proxy that sets `X-Forwarded-For` correctly.
- Put `UPLOAD_DIR` on encrypted, backed-up storage, or replace `src/lib/storage.ts` with a private S3/GCS bucket.
- Run `syncVisibleLoans` from a nightly job instead of on page load once the portfolio grows.
- Store Aadhaar only where it's legally permitted (Aadhaar Act / UIDAI rules). Otherwise leave the field empty and use other OVDs.
- Seed with `SEED_ADMIN_PASSWORD` / `SEED_COLLECTOR_PASSWORD`, then change the passwords.

## Project layout

```
prisma/              schema, migrations (incl. audit triggers), seed
src/proxy.ts         CSP nonce
src/lib/             security core: env, crypto, session, api wrapper, access scopes, audit, setup codes, rate limit, storage, validation, loan maths, ledger
src/lib/services/    business logic (customers, loans, payments, documents, reports, admin, auth)
src/app/api/         REST endpoints (thin wrappers over services)
src/app/{admin,collector,customer}/   role-specific screens
src/components/      shared views and forms
scripts/e2e.ts       end-to-end security + workflow test
```

## Running it yourself in production

See [docs/PRODUCTION.md](docs/PRODUCTION.md): local network, HTTPS with your own certificate, separate production database and keys, daily backups. No online services needed.
