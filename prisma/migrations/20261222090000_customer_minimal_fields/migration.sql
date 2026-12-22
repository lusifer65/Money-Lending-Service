-- Admin can register a customer with only name and age; the rest can be added later.
ALTER TABLE "Customer" ALTER COLUMN "mobile" DROP NOT NULL;
ALTER TABLE "Customer" ALTER COLUMN "address" DROP NOT NULL;
ALTER TABLE "Customer" ALTER COLUMN "occupation" DROP NOT NULL;
