-- Commission paid to the collector for a loan. Starts at 0; admin sets it after the money is given.
ALTER TABLE "Loan" ADD COLUMN "commissionPaise" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_commission_not_negative" CHECK ("commissionPaise" >= 0);
