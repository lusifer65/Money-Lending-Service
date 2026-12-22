-- Date the money was given (chosen at approval, may be in the past) and how much of it came from money
-- collected on other loans. The rest is the owner's own money. Null on older loans = all own money.
ALTER TABLE "Loan" ADD COLUMN "givenOn" TIMESTAMP(3);
ALTER TABLE "Loan" ADD COLUMN "fromCollectionsPaise" INTEGER;
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_fromCollections_range"
  CHECK ("fromCollectionsPaise" IS NULL OR ("fromCollectionsPaise" >= 0 AND ("disbursedAmountPaise" IS NULL OR "fromCollectionsPaise" <= "disbursedAmountPaise")));
