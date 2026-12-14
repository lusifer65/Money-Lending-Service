-- Weekly and one-time repayment on applications; term length for one-time loans.
ALTER TABLE "Loan" ADD COLUMN "requestedFrequency" TEXT NOT NULL DEFAULT 'DAILY';
ALTER TABLE "Loan" ADD COLUMN "requestedTermDays" INTEGER;
ALTER TABLE "Loan" ADD COLUMN "termDays" INTEGER;
