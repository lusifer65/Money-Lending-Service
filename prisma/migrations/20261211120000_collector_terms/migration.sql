-- Collector proposes "amount to collect" + processing fee instead of an interest %; monthly income becomes optional.
ALTER TABLE "Loan" ADD COLUMN "requestedTotalPaise" INTEGER;
ALTER TABLE "Loan" ADD COLUMN "requestedProcessingFeePaise" INTEGER;

-- Carry existing proposals over: total = amount + flat interest.
UPDATE "Loan"
SET "requestedTotalPaise" = "requestedAmountPaise" + ROUND("requestedAmountPaise"::numeric * "requestedInterestRateBps" / 10000)::integer
WHERE "requestedInterestRateBps" IS NOT NULL;

ALTER TABLE "Loan" DROP COLUMN "requestedInterestRateBps";
ALTER TABLE "Loan" ALTER COLUMN "monthlyIncomePaise" DROP NOT NULL;
