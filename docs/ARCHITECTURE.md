# Architecture guide

How the Loan Manager code is organised and how a request travels through it. Read this first; then
[FLOWS.md](FLOWS.md) walks through each business flow step by step.

## 1. The big picture

```mermaid
flowchart LR
    B[Browser<br/>phone or desktop] -->|page request| P[src/proxy.ts<br/>CSP nonce, x-path]
    P --> PG[Page<br/>src/app/role/...]
    B -->|fetch /api/...| R[API route<br/>src/app/api/...]
    PG -->|requirePageActor| S[Service<br/>src/lib/services/*]
    R -->|authed wrapper + Zod| S
    S -->|scoped Prisma queries| DB[(PostgreSQL)]
    S -->|audit in same transaction| A[(AuditLog<br/>append-only)]
    S -->|encrypted files| F[(storage/uploads)]
```

There are only **three layers** to keep in your head:

| Layer | Folder | Job | Never does |
|---|---|---|---|
| **UI** | `src/app/*`, `src/components/*` | Render pages, collect input, call APIs | Talk to the database directly |
| **API routes** | `src/app/api/**/route.ts` | Check session + role, parse input with Zod, call one service | Contain business rules |
| **Services** | `src/lib/services/*.ts` | All business rules, record-level access checks, DB writes, audit | Trust anything from the client |

Pages (server components) call services directly; client components call the API with `api()` from
`src/lib/client.ts`. Either way, **every rule lives in a service**, so it is enforced once.

## 2. Folder map

```
prisma/
  schema.prisma          data model (12 tables)
  migrations/            SQL migrations (incl. audit-log immutability triggers)
  seed.ts                small dev dataset, built through the real services
scripts/
  e2e.ts                 end-to-end workflow + access-control tests (HTTP against a running server)
  with-test-db.mjs       runs a command against the separate *_test database
  setup-postgres.*       one-time local DB role/database creation
src/
  proxy.ts               runs before every page: per-request CSP nonce, remembers requested path
  app/
    layout.tsx           root HTML, language boot script
    login/               login page (customer mobile + password or Google, first-time setup / staff password)
    admin/ collector/ customer/
                         one folder per role; layout.tsx enforces the role and draws the AppShell;
                         also not-found.tsx, error.tsx, loading.tsx, [...missing] fallbacks
    api/                 JSON API (see section 5)
  components/
    AppShell, NavLinks, AccountMenu   header, desktop tabs, mobile bottom bar + "More" sheet
    *View.tsx            big shared screens used by more than one role (LoanDetailView, CollectView…)
    forms/               client forms (each posts to one API route)
    ui.tsx, FormBits.tsx small building blocks (Badge, Section, Field, FormError…)
    T.tsx                bilingual text: <T en="…" hi="…" />
  lib/
    services/            business logic (customers, loans, payments, documents, reports, admin, auth)
    policy.ts            loan product limits (amount, tenure, fee 0.5–2% up to ₹1,000, interest cap, APR cap)
    loan-calc.ts         pure maths: totals, instalments, schedule dates, APR
    ledger.ts            pure maths: allocates payments to instalments (FIFO), overdue, balance
    access.ts            customerScope / loanScope / paymentScope / canViewDocType
    api.ts               authed()/open() route wrappers, CSRF origin check, error → JSON
    auth.ts              requirePageActor() and pageData() for pages
    session.ts           DB-backed sessions (cookie holds token, DB holds its hash)
    audit.ts             hash-chained, append-only audit writer
    crypto.ts            AES-256-GCM encryption, HMAC, random tokens
    storage.ts           encrypted file storage + signed, expiring file URLs
    validation.ts        every Zod input schema
    constants.ts         roles, statuses, document types, labels
    money.ts             paise ↔ ₹ formatting, IST date helpers
    client.ts            browser-side api() + useAction() hook
    redirects.ts         safe "return to this page after login" handling
    i18n.ts, lang-client.ts   language preference (localStorage) helpers
```

## 3. Request lifecycle

### A page (example: collector opens a loan)

1. `src/proxy.ts` adds a CSP nonce and an `x-path` header.
2. `src/app/collector/layout.tsx` calls `requirePageActor(["COLLECTOR"])`
   (`src/lib/auth.ts`). No session → redirect to `/login?next=…`; wrong role → own home page.
3. `src/app/collector/loans/[id]/page.tsx` renders `LoanDetailView`.
4. `LoanDetailView` calls `pageData(getLoanDetail(user, id))`. The service filters with
   `loanScope(user)` (collectors only see their own loans). Missing or out of scope → 404 page,
   with the same message for both, so nothing leaks.

### An API call (example: collector records a payment)

1. `PaymentForms.tsx` calls `api("/api/payments", { form })` (`src/lib/client.ts`).
2. `src/app/api/payments/route.ts` is wrapped in `authed(["ADMIN","COLLECTOR"], …)`
   (`src/lib/api.ts`): checks the `Origin` header (CSRF), the session and the role.
3. Input is parsed with `paymentSchema` (`src/lib/validation.ts`). Bad input → 400 with a message.
4. `recordPayment()` (`src/lib/services/payments.ts`) does the real work (see FLOWS.md §4).
5. Errors become JSON: `ApiError` → its status; Zod → 400; unique-key clash → 409; anything else → 500
   "Something went wrong" (details only in the server log).

## 4. Data model (prisma/schema.prisma)

```mermaid
erDiagram
    User ||--o{ Session : has
    User ||--o{ Customer : "collector of"
    Customer ||--o| User : "customer login"
    Customer ||--o{ Loan : takes
    Customer ||--o{ Document : "KYC docs"
    Loan ||--o{ Instalment : "schedule"
    Loan ||--o{ Payment : receives
    Loan ||--o{ Document : "disbursement proof"
    Payment ||--o{ Document : "payment proof"
    CompanyAccount ||--o{ Loan : "disbursed from"
    CompanyAccount ||--o{ Payment : "received into"
    Customer ||--o{ Grievance : raises
```

Also `OtpChallenge` (now holds one-time customer login setup codes), `RateLimit` and `AuditLog` (no relations; append-only).

Conventions:
- **Money is integer paise** (`…Paise` columns). ₹1 = 100 paise. Format with `inr()` from `money.ts`.
- **Status / type columns are strings** validated by `src/lib/constants.ts`.
- **Sensitive values** (`aadhaarEnc`, `panEnc`, `bankAccountEnc`) are encrypted; only `…Last4` is
  stored in clear for masking. `aadhaarHash` is an HMAC used to detect duplicates without decrypting.
- **Loan.collectorId** is copied from the customer so loan queries can be scoped cheaply.

## 5. API routes

| Route | Methods | Who | Service |
|---|---|---|---|
| `/api/auth/staff/login` | POST | anyone | `staffPasswordLogin` |
| `/api/auth/customer/login`, `/customer/setup` | POST | anyone | `customerPasswordLogin`, `setupCustomerPassword` |
| `/api/auth/customer/password` | POST | customer | `changeCustomerPassword` |
| `/api/auth/google/start`, `/callback` | GET | anyone (link mode: signed-in customer) | `lib/google.ts` → `googleLogin` / `linkGoogle` |
| `/api/auth/google/unlink` | POST | customer | `unlinkGoogle` |
| `/api/customers/[id]/login-setup` | POST | admin, own collector | `issueCustomerSetupCode` |
| `/api/auth/logout`, `/api/auth/me` | POST, GET | signed in | session |
| `/api/customers` (+`/[id]`, `/assign`, `/reveal`) | GET POST PATCH | admin, collector (reveal: admin) | customers.ts |
| `/api/documents` (+`/[id]`), `/api/files/[id]` | GET POST DELETE | by role + scope | documents.ts |
| `/api/loans` (+`/[id]`, `/submit`, `/decision`, `/disburse`, `/write-off`) | GET POST | decision/disburse/write-off: admin | loans.ts |
| `/api/payments` (+`/[id]/review`, `/customer-proof`) | GET POST | collector/admin; proof: customer | payments.ts |
| `/api/receipts/[id]` | GET | scoped | payments.ts `getReceipt` |
| `/api/reports/[type]` | GET | admin, collector (CSV: admin only, audited) | reports.ts |
| `/api/collectors`, `/api/company-accounts`, `/api/grievances`, `/api/audit` | various | mostly admin | admin.ts |

## 6. Security layers (where each one lives)

| Concern | Where |
|---|---|
| Role check per route | `authed([...roles])` in `src/lib/api.ts`; `requirePageActor` in `src/lib/auth.ts` |
| Record-level access | `customerScope` / `loanScope` / `paymentScope` in `src/lib/access.ts`, used in every service query |
| CSRF | `checkOrigin` in `src/lib/api.ts` |
| Sessions | `src/lib/session.ts`: random token in httpOnly cookie, only its SHA-256 in DB, idle + absolute expiry |
| Passwords | bcrypt for staff and customer passwords (`services/auth.ts`); setup codes stored as HMAC, 72 h, 5 attempts, single use (`src/lib/setup-code.ts`) |
| Google sign-in | OIDC code flow + PKCE, state and nonce in a signed one-use cookie; ID token claims checked (`lib/google-claims.ts`); only a Google id the customer linked while signed in can log in |
| Rate limiting / lockout | `src/lib/rate-limit.ts` (DB-backed); account locks after repeated bad passwords |
| Encryption at rest | `src/lib/crypto.ts` (AES-256-GCM) for KYC numbers and every uploaded file |
| Private documents | `src/lib/storage.ts` signed URLs (user-bound, 5 min) + re-check in `openDocument` |
| Audit trail | `src/lib/audit.ts`: written inside the same DB transaction; hash-chained; DB triggers block UPDATE/DELETE/TRUNCATE |
| Payment integrity | `services/payments.ts`: Zod amount checks, idempotency key, unique UTR/receipt refs, loan row lock (`FOR UPDATE`) against overpayment |
| Product limits | `src/lib/policy.ts`, enforced for collector proposals and admin approvals |
| Headers / CSP | `next.config.ts` and `src/proxy.ts` |

## 7. UI conventions

- **Language:** wrap every visible string in `<T en="…" hi="…" />`. Both are rendered; CSS shows the one in
  `html[data-lang]`. For attributes (placeholder, aria-label) use `useTr()`; for `<option>` use `<Opt>`.
  Server messages are `"English / हिंदी"` strings, shown by `FormError` in the active language.
- **Forms:** client component + `useAction()` (busy, error, success, redirect/refresh) + `api()`.
- **Style:** minimalist zinc palette; shared classes in `src/app/globals.css` (`btn-primary`, `input`, `card`…).
- **Mobile first:** bottom tab bar (`NavLinks.tsx`, "More" sheet when > 5 sections), full-screen modals on phones.

## 8. Running, testing, changing

```powershell
npm run dev               # app on http://localhost:3000 (dev database)
npm run db:migrate        # after editing prisma/schema.prisma: creates + applies a migration
npm run test:db           # recreate the separate loan_management_test database
npm run dev:test          # app on the TEST database (stop the normal dev server first)
npm run test:e2e:testdb   # end-to-end tests against the test database
npx tsc --noEmit          # typecheck
```

Where to make common changes:

| I want to… | Edit |
|---|---|
| Change loan limits (fee %, max amount, tenure, interest/APR cap) | `src/lib/policy.ts` |
| Change how totals / instalments / dates are computed | `src/lib/loan-calc.ts` |
| Change how payments are allocated or what counts as overdue | `src/lib/ledger.ts`, `OVERDUE_GRACE_DAYS` in `.env` |
| Add a field to customers | `schema.prisma` → migration → `validation.ts` → `services/customers.ts` → `forms/CustomerForm.tsx` |
| Add a page for a role | `src/app/<role>/<name>/page.tsx` + an entry in that role's `layout.tsx` NAV |
| Add an API endpoint | `src/app/api/<name>/route.ts` using `authed()` + a Zod schema + a service function |
| Add a status label / document type | `src/lib/constants.ts` |
