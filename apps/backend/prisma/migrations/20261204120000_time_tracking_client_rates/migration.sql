-- CreateTable
CREATE TABLE "TimeTrackingClientRate" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "hourlyRate" DECIMAL(65,30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeTrackingClientRate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TimeTrackingClientRate_clientId_fromDate_key" ON "TimeTrackingClientRate"("clientId", "fromDate");

-- AddForeignKey
ALTER TABLE "TimeTrackingClientRate" ADD CONSTRAINT "TimeTrackingClientRate_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "TimeTrackingClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
