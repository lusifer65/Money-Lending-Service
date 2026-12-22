# Business flows, step by step

Each flow lists what the user does, which file handles it, and what the server checks. File paths are
from the repo root. See [ARCHITECTURE.md](ARCHITECTURE.md) for the layers and folder map.

## 1. Loan status lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT: collector creates application
    DRAFT --> KYC_PENDING: submit, KYC missing
    DRAFT --> SUBMITTED: submit, KYC complete
    KYC_PENDING --> SUBMITTED: submit again after uploading
    KYC_PENDING --> APPROVED: admin approves without KYC
    KYC_PENDING --> REJECTED: admin rejects (reason)
    SUBMITTED --> APPROVED: admin approves (terms within policy)
    SUBMITTED --> REJECTED: admin rejects (reason)
    APPROVED --> DISBURSED: admin records disbursement + proof
    DISBURSED --> ACTIVE: first payment
    DISBURSED --> OVERDUE: dues unpaid past grace days
    ACTIVE --> OVERDUE: dues unpaid past grace days
    OVERDUE --> ACTIVE: arrears paid
    ACTIVE --> CLOSED: balance reaches 0
    OVERDUE --> CLOSED: balance reaches 0
    DISBURSED --> WRITTEN_OFF: admin (reason)
    ACTIVE --> WRITTEN_OFF: admin (reason)
    OVERDUE --> WRITTEN_OFF: admin (reason)
```

- DRAFT → APPROVED/REJECTED and the disbursement are explicit actions in `src/lib/services/loans.ts`.
- DISBURSED / ACTIVE / OVERDUE / CLOSED are **derived** from the ledger by `syncLoanStatus()` after every
  payment and whenever a loan is opened. Overdue starts after `OVERDUE_GRACE_DAYS` (`.env`, default 2).
- Customers never see DRAFT or KYC_PENDING loans (`loanScope` in `src/lib/access.ts`).

## 2. Login

```mermaid
sequenceDiagram
    actor U as User
    participant L as LoginForm.tsx
    participant API as /api/auth/*
    participant S as services/auth.ts
    U->>L: Staff: mobile/email + password
    L->>API: POST /api/auth/staff/login
    API->>S: staffPasswordLogin (rate limit, bcrypt, lockout)
    U->>L: Customer: mobile + password
    L->>API: POST /api/auth/customer/login
    API->>S: customerPasswordLogin (rate limit, bcrypt, lockout)
    S-->>L: session cookie + redirect to role home
    L->>U: go to ?next page if it is inside the user's area, else home
```

- **No SMS/OTP.** A new customer has no password. Staff open the customer's page and tap **Generate setup
  code** (`POST /api/customers/[id]/login-setup`, audited). The customer taps **First time or forgot password?**,
  enters mobile + code + a new password (`POST /api/auth/customer/setup`) and is logged in. The same path
  resets a forgotten password and signs out other devices. Wrong password and unknown mobile give the same error.
- **Google (optional).** A signed-in customer taps **Connect Google** (Login & security on their home page):
  `/api/auth/google/start?mode=link` → Google → `/api/auth/google/callback` stores Google's account id on the
  user (`GOOGLE_LINKED`, audited). Afterwards **Continue with Google** on the login page logs them in. A Google
  account that was never linked gets "not connected yet"; email addresses are never used to find an account.
- **Files:** `src/app/login/*`, `src/lib/services/auth.ts`, `src/lib/setup-code.ts`, `src/lib/google.ts`, `src/lib/session.ts`,
  `src/lib/redirects.ts` (`safeNext` prevents open redirects).
- **Session:** a random token in an httpOnly cookie; the DB stores only its SHA-256. It expires after
  `SESSION_IDLE_MINUTES` idle or `SESSION_TTL_MINUTES` total. An expired session sends the user to
  `/login?reason=expired&next=…`.

## 3. Customer onboarding → loan application (collector)

1. **Customers → "+ New customer"** opens `NewCustomerModal` → `CustomerForm` → `POST /api/customers`.
   - `createCustomer()` (`services/customers.ts`) validates (`customerCreateSchema`), encrypts Aadhaar/PAN/bank
     (`crypto.ts`), stores `aadhaarHash` to block duplicates, creates the customer's login user (no password until they set one),
     assigns the collector, and writes `CUSTOMER_CREATE` to the audit log, all in one transaction.
   - Collectors must fill mobile, address and occupation. Admin needs only name and age, and may add the rest later
     (**Add missing details** on the customer page); the login is created once a mobile number is added.
2. **Upload KYC documents** (`DocumentUploader` → `POST /api/documents`): photo, Aadhaar, address proof are
   required (`REQUIRED_KYC` in `constants.ts`). Files are type-checked, encrypted, and stored under a random
   name in `storage/uploads` (`storage.ts`).
3. **New loan** (`LoanApplicationForm` → `POST /api/loans` → `createApplication()`):
   - Collector picks how the customer repays: **Daily** (number of days, optional "no Sundays"),
     **Weekly** (number of weeks, up to 52), **Custom** (every 2–90 days within a total number of days) or **One time** (whole amount after N days, up to 365).
   - Then **amount given**, **amount to collect**, processing fee (defaults to 1%, may be set from 0.5% up to 2%, never above ₹1,000), purpose.
   - The form previews: what the customer repays each time = collect ÷ instalments, and per day (one time: the
     full amount on one date); customer receives = given − fee.
   - Stored as `requestedFrequency`, `requestedInstalments` (1 for one time) and `requestedTermDays` (one time only).
   - Server re-checks everything against `src/lib/policy.ts` and stores it as a **proposal**
     (`requestedTotalPaise`, `requestedProcessingFeePaise`, …). One open loan per customer.
4. **Submit** (`POST /api/loans/[id]/submit`): missing KYC → `KYC_PENDING` with the list of what's missing;
   otherwise `SUBMITTED`. When admin submits, it is always `SUBMITTED`.

## 4. Approval and disbursement (admin)

1. **Approve / reject** (`DecisionForm` in `forms/AdminLoanForms.tsx` → `POST /api/loans/[id]/decision`):
   - Documents, the 4 checklist items and remarks are optional for admin; a reason is needed only to reject.
     The checklist is stored as ticked and missing KYC is written to the audit log.
   - Terms start from the collector's proposal (frequency included; admin may change it); the form shows
     policy problems live and disables Approve. Approved terms keep `frequency` and, for one time, `termDays`.
   - `decideApplication()` enforces the policy again, computes total payable, instalment and APR
     (`loan-calc.ts`), and records who approved, when, and why.
   - The form also asks **when the money was given** (today or earlier), **when collection starts**, and **where the
     money came from** (own money, or partly from collections). These prefill the disbursement form.
2. **Disburse** (`DisburseForm` → `POST /api/loans/[id]/disburse` → `disburseLoan()`):
   - Amount must equal **sanctioned − processing fee**, paid from an active **company** account
     (never a personal one), with a unique reference and a proof upload. It can be split over up to 5 payments
     (`DisbursementPart`), each with its own account, mode and reference.
   - Creates the instalment schedule from the first due date (`buildSchedule`), sets `DISBURSED`:
     daily = every day (Sundays skipped if chosen), weekly = every 7 days, custom = every `termDays` days, one time = a single instalment.
     For one time the first due date is the repayment date (suggested: disbursement + agreed days); it fixes
     `termDays` and the APR is recomputed from it.

## 5. Daily collection (collector)

```mermaid
sequenceDiagram
    actor C as Collector
    participant F as PaymentForms.tsx
    participant S as services/payments.ts
    participant DB as PostgreSQL
    C->>F: amount, date, method (+UPI/UTR ref, proof)
    F->>S: POST /api/payments (idempotencyKey)
    S->>S: same key seen? return the original receipt
    S->>S: loan in my scope + repayable? date valid? company account for UPI/bank?
    S->>S: same amount+date in last 2 min? → 409 "possible duplicate"
    S->>DB: BEGIN; SELECT loan FOR UPDATE (one payment per loan at a time)
    S->>DB: insert payment; confirmed total ≤ total payable? else rollback 400
    S->>DB: proof file + audit PAYMENT_RECORD + syncLoanStatus; COMMIT
    S-->>F: receipt number → receipt page
```

- The receipt page (`ReceiptView.tsx`) shows the balance after the payment; customers see the same
  receipt in their portal straight away.
- Unique DB keys also block reused UPI/UTR references and receipt-book numbers (409).

## 6. Customer pays by UPI and uploads proof

1. Customer → **Upload payment proof** (`/customer/pay/[loanId]` → `POST /api/payments/customer-proof`).
   Saved as a **PENDING** payment; it does not reduce the balance yet.
2. Admin/collector → **Verify payments** (`/admin/payments`) → `POST /api/payments/[id]/review`
   (`reviewPayment()`): CONFIRM (same lock + overpayment check as above) or REJECT with a note.

## 7. Viewing a private document

1. A page asks the service for documents; each comes with a **signed URL** (`signedFileUrl` in
   `storage.ts`) bound to the current user and valid for 5 minutes.
2. `GET /api/files/[id]?exp&sig` → `openDocument()` re-checks the signature, the document type
   (`canViewDocType`: Aadhaar/PAN/cheque are admin-only), and that the owner customer/loan is in scope.
3. File is decrypted and streamed with `no-store` caching; a `DOCUMENT_VIEW` audit entry is written.

## 8. Audit trail

- `audit()` in `src/lib/audit.ts` is called **inside the same transaction** as the change, so a change
  and its audit entry commit or fail together.
- Each entry stores actor, role, IP, device, old/new values (sensitive keys redacted), and
  `hash = sha256(previous hash + entry)`. A Postgres advisory lock keeps the chain in order.
- DB triggers (`prisma/migrations/*_audit_immutable`) reject UPDATE, DELETE and TRUNCATE on `AuditLog`.
- Admin → **Audit log** runs `verifyAuditChain()` and reports the first broken entry, if any.

## 9. When things go wrong (fallbacks)

| Situation | What the user sees | File |
|---|---|---|
| Wrong / missing / not-your record ID | "Not found" inside the app, with Home and Back | `src/app/<role>/not-found.tsx`, `pageData()` |
| Unknown URL inside an area | same not-found page | `src/app/<role>/[...missing]/page.tsx` |
| Not logged in | login, then back to the requested page | `requirePageActor` + `src/lib/redirects.ts` |
| Logged in, opens /login | own home page (or `next`) | `src/app/login/page.tsx` |
| Wrong role's area | own home page | `requirePageActor` |
| Session expired mid-task | login with "Your session expired" and back | `src/lib/client.ts` (401 handling) |
| Network down | "No internet connection" in forms | `src/lib/client.ts` |
| Unexpected crash | "Something went wrong", Try again, reference code | `src/app/<role>/error.tsx`, `src/app/global-error.tsx` |
