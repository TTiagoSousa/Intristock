-- AlterTable
ALTER TABLE "CompanyWorkflowRun" ADD COLUMN     "triggeredById" TEXT;

-- CreateTable
CREATE TABLE "CompanyWorkflowMember" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'viewer',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyWorkflowMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CompanyWorkflowMember_userId_idx" ON "CompanyWorkflowMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyWorkflowMember_workflowId_userId_key" ON "CompanyWorkflowMember"("workflowId", "userId");

-- AddForeignKey
ALTER TABLE "CompanyWorkflowRun" ADD CONSTRAINT "CompanyWorkflowRun_triggeredById_fkey" FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyWorkflowMember" ADD CONSTRAINT "CompanyWorkflowMember_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "CompanyWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyWorkflowMember" ADD CONSTRAINT "CompanyWorkflowMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
