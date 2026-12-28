-- AlterTable
ALTER TABLE "CompanyWorkflow" ADD COLUMN     "nextRunAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CompanyWorkflowRun" ADD COLUMN     "parentRunId" TEXT,
ADD COLUMN     "result" JSONB,
ADD COLUMN     "seed" JSONB,
ADD COLUMN     "waitUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CompanyWorkflowRunStep" ADD COLUMN     "attempt" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "waitUntil" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "CompanyWorkflow_enabled_nextRunAt_idx" ON "CompanyWorkflow"("enabled", "nextRunAt");

-- CreateIndex
CREATE INDEX "CompanyWorkflowRun_status_waitUntil_idx" ON "CompanyWorkflowRun"("status", "waitUntil");

-- CreateIndex
CREATE INDEX "CompanyWorkflowRun_parentRunId_idx" ON "CompanyWorkflowRun"("parentRunId");
