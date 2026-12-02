-- AlterTable
ALTER TABLE "TimeTrackingClient" ADD COLUMN     "billingCycle" TEXT NOT NULL DEFAULT 'hours';

-- AlterTable
ALTER TABLE "TimeTrackingConnection" ADD COLUMN     "importFrom" DATE;

-- AlterTable
ALTER TABLE "TimeTrackingSettlement" ADD COLUMN     "tipAmount" DECIMAL(65,30);
