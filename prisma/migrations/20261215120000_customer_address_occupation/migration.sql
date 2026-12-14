-- AlterTable
ALTER TABLE "Customer" ADD COLUMN "district" TEXT,
ADD COLUMN "pincode" TEXT,
ADD COLUMN "state" TEXT,
ALTER COLUMN "nomineeName" DROP NOT NULL,
ALTER COLUMN "nomineeRelation" DROP NOT NULL;

-- CreateTable
CREATE TABLE "Occupation" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Occupation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Occupation_nameKey_key" ON "Occupation"("nameKey");
