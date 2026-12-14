-- CreateTable
CREATE TABLE "CashHandover" (
    "id" TEXT NOT NULL,
    "collectorId" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "receivedOn" TIMESTAMP(3) NOT NULL,
    "method" TEXT NOT NULL,
    "referenceNo" TEXT,
    "note" TEXT,
    "receivedById" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashHandover_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CashHandover_idempotencyKey_key" ON "CashHandover"("idempotencyKey");

-- CreateIndex
CREATE INDEX "CashHandover_collectorId_idx" ON "CashHandover"("collectorId");

-- CreateIndex
CREATE INDEX "CashHandover_receivedOn_idx" ON "CashHandover"("receivedOn");

-- AddForeignKey
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_collectorId_fkey" FOREIGN KEY ("collectorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
