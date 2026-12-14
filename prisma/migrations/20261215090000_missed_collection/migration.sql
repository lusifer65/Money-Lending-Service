-- CreateTable
CREATE TABLE "MissedCollection" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MissedCollection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MissedCollection_day_idx" ON "MissedCollection"("day");

-- CreateIndex
CREATE UNIQUE INDEX "MissedCollection_loanId_day_key" ON "MissedCollection"("loanId", "day");

-- AddForeignKey
ALTER TABLE "MissedCollection" ADD CONSTRAINT "MissedCollection_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
