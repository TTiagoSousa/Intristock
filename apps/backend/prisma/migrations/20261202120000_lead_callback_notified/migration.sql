-- AlterTable
ALTER TABLE "CompanyLead" ADD COLUMN     "callbackNotifiedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "PersonalPortfolioTransaction_date_idx" ON "PersonalPortfolioTransaction"("date");
