-- AlterTable
ALTER TABLE "Customer" ADD COLUMN "kycOptional" TEXT[] DEFAULT ARRAY[]::TEXT[];
