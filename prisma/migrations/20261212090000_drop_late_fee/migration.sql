-- Late charges were disclosed but never applied to the ledger; removed until a capped, agreement-backed
-- late-fee ledger exists. No charge was ever levied, so no balances change.
ALTER TABLE "Loan" DROP COLUMN "lateFeePerDayPaise";
