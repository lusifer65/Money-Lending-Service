-- Custom repayment: the application only says "collect every N days"; admin sets the number of instalments at approval.
ALTER TABLE "Loan" ALTER COLUMN "requestedInstalments" DROP NOT NULL;
