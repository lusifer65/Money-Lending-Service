-- One disbursement can be paid from several company accounts: one row per transfer.
CREATE TABLE "DisbursementPart" (
  "id" TEXT NOT NULL,
  "loanId" TEXT NOT NULL,
  "seq" INTEGER NOT NULL,
  "amountPaise" INTEGER NOT NULL,
  "mode" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "companyAccountId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DisbursementPart_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DisbursementPart_amount_positive" CHECK ("amountPaise" > 0)
);
CREATE UNIQUE INDEX "DisbursementPart_reference_key" ON "DisbursementPart"("reference");
CREATE UNIQUE INDEX "DisbursementPart_loanId_seq_key" ON "DisbursementPart"("loanId", "seq");
ALTER TABLE "DisbursementPart" ADD CONSTRAINT "DisbursementPart_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DisbursementPart" ADD CONSTRAINT "DisbursementPart_companyAccountId_fkey" FOREIGN KEY ("companyAccountId") REFERENCES "CompanyAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Loans already disbursed were paid from one account.
INSERT INTO "DisbursementPart" ("id", "loanId", "seq", "amountPaise", "mode", "reference", "companyAccountId", "createdAt")
SELECT gen_random_uuid()::text, "id", 1, "disbursedAmountPaise", "disbursementMode", "disbursementRef", "companyAccountId", "disbursedAt"
FROM "Loan"
WHERE "disbursedAt" IS NOT NULL AND "disbursedAmountPaise" > 0 AND "disbursementMode" IS NOT NULL AND "disbursementRef" IS NOT NULL AND "companyAccountId" IS NOT NULL;
