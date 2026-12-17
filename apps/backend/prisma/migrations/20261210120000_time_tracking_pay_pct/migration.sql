-- AlterTable
ALTER TABLE "TimeTrackingPerson" ADD COLUMN     "payPct" DECIMAL(65,30);

-- CreateTable
CREATE TABLE "TimeTrackingPersonClientShare" (
    "id" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "payPct" DECIMAL(65,30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TimeTrackingPersonClientShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TimeTrackingPersonClientShare_clientId_idx" ON "TimeTrackingPersonClientShare"("clientId");

-- CreateIndex
CREATE UNIQUE INDEX "TimeTrackingPersonClientShare_personId_clientId_key" ON "TimeTrackingPersonClientShare"("personId", "clientId");

-- AddForeignKey
ALTER TABLE "TimeTrackingPersonClientShare" ADD CONSTRAINT "TimeTrackingPersonClientShare_personId_fkey" FOREIGN KEY ("personId") REFERENCES "TimeTrackingPerson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeTrackingPersonClientShare" ADD CONSTRAINT "TimeTrackingPersonClientShare_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "TimeTrackingClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
