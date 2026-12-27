-- AlterTable
ALTER TABLE "CompanyWorkflowRun" ADD COLUMN     "retryOfId" TEXT;

-- AlterTable
ALTER TABLE "ProjectTaskComment" ADD COLUMN     "externalKey" TEXT;

-- CreateIndex
CREATE INDEX "CompanyPayment_companyId_status_paymentDate_idx" ON "CompanyPayment"("companyId", "status", "paymentDate");

-- CreateIndex
CREATE INDEX "CompanyStockMovement_companyId_itemId_occurredAt_idx" ON "CompanyStockMovement"("companyId", "itemId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyWorkflowRun_retryOfId_key" ON "CompanyWorkflowRun"("retryOfId");

-- CreateIndex
CREATE INDEX "CompanyWorkflowRun_companyId_startedAt_idx" ON "CompanyWorkflowRun"("companyId", "startedAt");

-- CreateIndex
CREATE INDEX "CompanyWorkflowRun_workflowId_status_idx" ON "CompanyWorkflowRun"("workflowId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectTaskComment_taskId_externalKey_key" ON "ProjectTaskComment"("taskId", "externalKey");
