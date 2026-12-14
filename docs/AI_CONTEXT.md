# Codebase map (compact, for AI assistants)

Next.js 16 App Router (`src/proxy.ts` replaces middleware) · React 19 · TS · Prisma 6 + PostgreSQL · Tailwind 4 · Zod 4.
Human docs: `docs/ARCHITECTURE.md` (layers, folders, security), `docs/FLOWS.md` (status machine, each flow). Read on demand.

## Layers (rules live ONLY in services)
- `src/app/<admin|collector|customer>/**/page.tsx`: server pages; `layout.tsx` calls `requirePageActor([role])`; data via `pageData(service(...))` (404 on missing/out-of-scope).
- `src/app/api/**/route.ts`: thin; `authed([roles], fn)` from `lib/api.ts` (CSRF origin, session, role, error→JSON) → Zod schema from `lib/validation.ts` → one service call.
- `src/lib/services/{customers,loans,payments,documents,reports,admin,auth}.ts`: business rules, scoped queries, `$transaction` + `audit()` inside it.
- Client forms (`src/components/forms/*`) use `api()` + `useAction()` from `lib/client.ts`.

## Invariants (do not break)
- Every customer/loan/payment query is ANDed with `customerScope/loanScope/paymentScope(user)` (`lib/access.ts`). Collectors = own; customers = own, no DRAFT/KYC_PENDING.
- Money = integer paise (`…Paise`). Format with `inr()` (`lib/money.ts`). Dates: IST helpers in `money.ts`.
- Loan limits only in `lib/policy.ts` (`policyViolations`, `processingFeeBounds`, `toTerms`); enforced in `createApplication` AND `decideApplication`. Fee default 1%, min 0.5%, max 2%. No late charges exist.
- Terms maths in `lib/loan-calc.ts` (interest = collect − given; total; instalment; schedule; APR). Frequencies DAILY / WEEKLY / ONE_TIME (`constants.ts`); ONE_TIME = 1 instalment after `termDays` (fixed at disbursement). Ledger is derived, never stored: `lib/ledger.ts` (FIFO), statuses DISBURSED/ACTIVE/OVERDUE/CLOSED set by `syncLoanStatus`.
- Customers: address = line + pincode/district/state (`lib/address.ts` `fullAddress`; pincode lookup `services/pincode.ts` → India Post API, server-side, only the pincode is sent). Occupation pick-list `Occupation` (`services/occupations.ts`; new values saved on customer save; admin deletes). Create accepts multipart `photo`/`aadhaarPhoto`/`aadhaarBackPhoto`/`panPhoto`/`chequePhoto` (same tx). KYC required = PHOTO, AADHAAR, AADHAAR_BACK (`REQUIRED_KYC`; back skipped if `Customer.aadhaarBothSides`; any skipped if in `Customer.kycOptional`, set by admin via `/api/customers/[id]/kyc-optional`). No nominee.
- Day-by-day view (`lib/daybook.ts`, derived) + "Not received today" notes (`MissedCollection`, `services/collections.ts`, `/api/loans/[id]/not-received`, collectors today only, admin any day since disbursement, blocked on days with a payment, audited; reasons hidden from customers). Admin can re-date a payment (`changePaymentDate`, `/api/payments/[id]/date`, reason required, audited). Admin Loans tab defaults to Running (`components/RunningLoans.tsx`).
- Collector cash handover (`CashHandover`, `services/handovers.ts`, `/api/handovers`, admin page `/admin/cash`): cash in hand = CONFIRMED CASH collector payments − handovers; admin records receipt (≤ in hand, collector row locked FOR UPDATE, idempotencyKey, audited CASH_HANDOVER_RECEIVED); append-only; collectors see own total on home.
- DB guards (migration 20261215200000_money_guards): Payment rows can never be DELETEd (reject/re-date instead), CashHandover is append-only, amounts CHECK > 0. `npm run db:check` = read-only health check (audit chain, files on disk, overpaid/closed loans, cash handovers); `npm run db:backup` = dev DB + uploads into ./backups (git-ignored). Long forms use `<UnsavedGuard />` (FormBits) to warn before reload/close.
- Upload requests (`UploadRequest`, `services/upload-requests.ts`, `/api/upload-requests`): customers upload ONLY what staff asked for (a KYC doc or a payment proof for a loan); `customer-proof` requires an OPEN PAYMENT_PROOF `requestId` and closes it in the same tx. Customer sees `RequestsPopup` (once per session per request) + banner on `/customer`, uploads at `/customer/requests/[id]`. One open request per thing (partial unique index). APR is hidden from customers (null in `getLoanDetail`).
- Payments: idempotencyKey, unique refs, `lockRepayableLoan` (SELECT … FOR UPDATE) then `assertNotOverpaid` in the same tx.
- Disbursed amount must equal principal − fee, from an active `CompanyAccount`.
- Sensitive fields encrypted (`lib/crypto.ts`), shown masked (`lib/mask.ts`); full Aadhaar/PAN/bank only via admin `reveal` (audited). Files encrypted (`lib/storage.ts`), served only by `/api/files/[id]` with user-bound signed URL + scope re-check.
- Login has NO OTP/SMS (owner decision, Dec 2026): staff = password; customers = mobile + own password (`passwordHash`), first set/reset via staff-issued one-time setup code (`lib/setup-code.ts`, `OtpChallenge` purpose `CUSTOMER_LOGIN_SETUP`), or Google only after the customer links it while signed in (`lib/google.ts`, matched on `User.googleSub`, never email). Never show or log passwords/codes.
- `AuditLog` is append-only + hash-chained (`lib/audit.ts`, DB triggers). Never update/delete it; redact secrets in old/new values.
- UI text bilingual: `<T en="" hi="" />`; attributes `useTr()`; options `<Opt>`; server errors `"English / हिंदी"`.
- Statuses/doc types/labels: `lib/constants.ts`. Schema: `prisma/schema.prisma` (change → `npm run db:migrate`).

## Commands
`npm run dev` · `npm run db:check` · `npm run db:backup` · `npx tsc --noEmit` · `npm run build` · tests: `npm run test:db` → `npm run dev:test` (stop dev first) → `npm run test:e2e:testdb` (`scripts/e2e.ts`, HTTP checks). Never run e2e against the dev DB; never reset the dev DB without the user's explicit OK.

## Self-hosted production (`docs/PRODUCTION.md`)
`npm run prod:*` scripts (`scripts/prod/`): everything in `~/LoanManager` (config/prod.env with own keys, app/ deployed copy, data/, certs/, backups/, logs/), DB `loan_management_prod`, HTTPS custom server (`server.mjs`, own CA, sets X-Forwarded-For from socket), daily backup task. Never point dev tools or e2e at it.

## Seed logins (dev only)
admin@example.com / Admin@Dev12345 · collector 9000000002 / Collector@Dev123 · customer 9876543210 / Customer@Dev123 (fresh seed only).
