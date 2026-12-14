-- CreateTable
CREATE TABLE "UploadRequest" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "loanId" TEXT,
    "kind" TEXT NOT NULL,
    "docType" TEXT,
    "message" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "requestedById" TEXT NOT NULL,
    "documentId" TEXT,
    "paymentId" TEXT,
    "closedById" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UploadRequest_customerId_status_idx" ON "UploadRequest"("customerId", "status");

-- AddForeignKey
ALTER TABLE "UploadRequest" ADD CONSTRAINT "UploadRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- At most one open request for the same thing.
CREATE UNIQUE INDEX "UploadRequest_one_open" ON "UploadRequest"("customerId", "kind", COALESCE("docType", ''), COALESCE("loanId", '')) WHERE "status" = 'OPEN';
