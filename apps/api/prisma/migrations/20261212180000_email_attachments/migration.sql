-- AlterTable
ALTER TABLE "Document" ADD COLUMN     "emailMessageId" TEXT,
ADD COLUMN     "fileName" TEXT;

-- AlterTable
ALTER TABLE "EmailMessage" ADD COLUMN     "droppedAttachments" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateIndex
CREATE INDEX "Document_emailMessageId_idx" ON "Document"("emailMessageId");

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_emailMessageId_fkey" FOREIGN KEY ("emailMessageId") REFERENCES "EmailMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
