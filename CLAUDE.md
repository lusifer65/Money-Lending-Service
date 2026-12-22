# Loan Management App

Build a secure, mobile-first loan-management application for daily loan collections. Use simple Hindi and English labels throughout the interface.

## Roles and access

### Admin

- Has full access to customers, collectors, loans, payments, documents, reports, and audit logs.
- Creates, edits, disables, and assigns collectors.
- Reviews loan applications and approves or rejects them.
- Records loan terms only after compliance review: principal, interest/APR, tenure, repayment schedule, and late charges.
- Records disbursement details and uploads payment proof.
- Can view collector performance, daily collections, overdue loans, and portfolio totals.

### Collector

- Can access only customers and loans assigned to that collector.
- Can register a customer and submit a loan application for admin approval.
- Can collect and record daily repayments, including amount, date, payment method, receipt number, and payment proof.
- Cannot approve/reject loans, alter approved loan terms, view other collectors' data, or export sensitive documents.
- Can see only the minimum customer information needed to perform assigned work.

### Customer

- Signs in with their mobile number and a password they set themselves (first set/reset with a one-time setup code from staff), or with Google once they have connected it from their profile. No SMS/OTP — owner decision, December 2026.
- Can access only their own profile, loan terms, repayment schedule, payment history, balance, due dates, and receipts.
- Can upload a document or a payment proof only when admin or the collector asks for it (shown as a popup and a dashboard banner).
- Cannot view other customers, collectors, or admin data.

## Loan workflow

1. Collector creates customer profile and uploads required documents.
2. Collector submits a loan application.
3. Admin reviews KYC, affordability, documents, and fraud flags.
4. Admin approves or rejects the application. Documents, review checklist and remarks are optional for admin approval; rejection needs a recorded reason (owner decision, Dec 2026).
5. Admin records disbursement and uploads proof.
6. Collector records authorised daily repayments and provides a receipt.
7. Customer sees the updated ledger and balance immediately.

## Customer information

Collect only necessary information. Admin can register a customer with only name and age; collectors must fill the required fields (owner decision, Dec 2026).

- Name, mobile number, address (house/street, pincode, district, state), age, occupation/business type, and bank-account details. No nominee (owner decision, Dec 2026).
- KYC documents: customer photo and Aadhaar front and back (one file may show both sides) are required; PAN card and cancelled cheque optional. Admin can make a required document optional for one customer. JPG or PDF.
- Documents only when required: customer photo, identity proof, address proof, cancelled cheque, and other approved KYC documents.

Never expose full Aadhaar numbers to collectors or customers. Store Aadhaar and document data only when legally permitted and use masking, encryption, strict access controls, and private signed URLs.

## Security requirements

- Enforce role-based access control on the backend for every API and database query; UI hiding alone is not security.
- Customers: mobile + self-chosen password (hashed, lockout, weak passwords rejected) or a Google account they linked themselves (never matched by email). Staff: strong passwords. No SMS/OTP.
- Hash passwords; expire sessions; rate-limit login, setup-code and Google sign-in attempts.
- Encrypt sensitive data at rest and in transit.
- Store uploaded documents privately; never use public URLs.
- Maintain immutable audit logs for create, update, approval, rejection, disbursement, payment, download, and deletion events. Record actor, timestamp, IP/device where appropriate, and old/new values.
- Mask bank-account and Aadhaar values by default.
- Validate payment amounts server-side. Do not allow duplicate repayment entries.
- Do not permit staff to use personal accounts for collections or disbursals.

## Required screens

- Login (staff password, customer password or Google) and first-time password setup
- Admin dashboard
- Collector dashboard
- Customer dashboard
- Customer profile and KYC documents
- Loan application form
- Loan approval/rejection page
- Disbursement proof page
- Daily collection form
- Customer ledger, receipts, and payment history
- Overdue and daily-collection reports
- Collector-wise performance report
- Audit-log viewer for admins

## Status values

Use clear statuses: Draft, KYC Pending, Submitted, Approved, Rejected, Disbursed, Active, Overdue, Closed, and Written Off.

## Product constraints

- Interest, fees, and repayment terms must be transparent and configurable only by authorised admins.
- The app must show total payable amount, instalment amount, due dates, paid amount, and outstanding balance.
- Include a customer grievance/contact path.
- Avoid coercive collection features: no contact-list access, public shaming, threats, or unauthorised sharing of customer data.

## Codebase map

@docs/AI_CONTEXT.md
