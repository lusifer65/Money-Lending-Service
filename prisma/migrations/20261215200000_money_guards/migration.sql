-- Database-level guards for money records, so no code path (or manual SQL) can lose or corrupt them.

-- Amounts must be positive.
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_positive" CHECK ("amountPaise" > 0);
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_amount_positive" CHECK ("amountPaise" > 0);

-- Who received the cash must be a real user.
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Payments are never deleted (a wrong one is REJECTED or re-dated, both audited).
CREATE OR REPLACE FUNCTION money_record_no_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% rows cannot be deleted', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payment_no_delete BEFORE DELETE ON "Payment" FOR EACH ROW EXECUTE FUNCTION money_record_no_delete();
CREATE TRIGGER payment_no_truncate BEFORE TRUNCATE ON "Payment" FOR EACH STATEMENT EXECUTE FUNCTION money_record_no_delete();

-- Cash handovers are append-only: never edited or deleted.
CREATE OR REPLACE FUNCTION cash_handover_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'CashHandover is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER cash_handover_no_update_delete BEFORE UPDATE OR DELETE ON "CashHandover" FOR EACH ROW EXECUTE FUNCTION cash_handover_immutable();
CREATE TRIGGER cash_handover_no_truncate BEFORE TRUNCATE ON "CashHandover" FOR EACH STATEMENT EXECUTE FUNCTION cash_handover_immutable();
