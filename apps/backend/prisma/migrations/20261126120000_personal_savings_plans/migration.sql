-- AlterTable
ALTER TABLE "PersonalPortfolioTransaction" ADD COLUMN     "savingsPeriodId" TEXT;

-- CreateTable
CREATE TABLE "PersonalSavingsPlan" (
    "portfolioId" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "currencyId" TEXT NOT NULL,
    "bankAccountId" TEXT,
    "startDate" DATE NOT NULL,
    "termLength" INTEGER,
    "termUnit" TEXT NOT NULL DEFAULT 'months',
    "renewal" TEXT NOT NULL DEFAULT 'none',
    "maxRenewals" INTEGER,
    "maturityTarget" TEXT NOT NULL DEFAULT 'stay',
    "maturityPortfolioId" TEXT,
    "minOpening" DECIMAL(65,30),
    "minBalance" DECIMAL(65,30),
    "maxBalance" DECIMAL(65,30),
    "topUps" TEXT NOT NULL DEFAULT 'free',
    "topUpMin" DECIMAL(65,30),
    "topUpMax" DECIMAL(65,30),
    "topUpTotalMax" DECIMAL(65,30),
    "topUpUntil" DATE,
    "withdrawals" TEXT NOT NULL DEFAULT 'free',
    "penalty" TEXT NOT NULL DEFAULT 'none',
    "penaltyValue" DECIMAL(65,30),
    "payEvery" INTEGER NOT NULL DEFAULT 1,
    "payUnit" TEXT NOT NULL DEFAULT 'months',
    "payDay" INTEGER,
    "capitalize" BOOLEAN NOT NULL DEFAULT true,
    "capitalizeFrom" DATE,
    "payoutTarget" TEXT NOT NULL DEFAULT 'out',
    "payoutPortfolioId" TEXT,
    "dayCount" TEXT NOT NULL DEFAULT 'act_360',
    "taxPct" DECIMAL(65,30) NOT NULL DEFAULT 28,
    "generateFrom" DATE NOT NULL,
    "syncedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonalSavingsPlan_pkey" PRIMARY KEY ("portfolioId")
);

-- CreateTable
CREATE TABLE "PersonalSavingsRate" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "ratePct" DECIMAL(65,30) NOT NULL,
    "spreadPct" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "indexTenor" INTEGER,
    "reviewEveryMonths" INTEGER,
    "tiers" JSONB,
    "tierMode" TEXT NOT NULL DEFAULT 'marginal',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PersonalSavingsRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PersonalSavingsContribution" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "everyMonths" INTEGER NOT NULL DEFAULT 1,
    "day" INTEGER NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE,
    "bankAccountId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PersonalSavingsContribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PersonalSavingsPeriod" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "startDate" DATE,
    "date" DATE NOT NULL,
    "computedGross" DECIMAL(65,30) NOT NULL,
    "computedTax" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "ratePct" DECIMAL(65,30),
    "status" TEXT NOT NULL DEFAULT 'auto',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonalSavingsPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PersonalSavingsPlan_currencyId_idx" ON "PersonalSavingsPlan"("currencyId");

-- CreateIndex
CREATE INDEX "PersonalSavingsPlan_bankAccountId_idx" ON "PersonalSavingsPlan"("bankAccountId");

-- CreateIndex
CREATE INDEX "PersonalSavingsPlan_maturityPortfolioId_idx" ON "PersonalSavingsPlan"("maturityPortfolioId");

-- CreateIndex
CREATE INDEX "PersonalSavingsPlan_payoutPortfolioId_idx" ON "PersonalSavingsPlan"("payoutPortfolioId");

-- CreateIndex
CREATE UNIQUE INDEX "PersonalSavingsRate_planId_fromDate_key" ON "PersonalSavingsRate"("planId", "fromDate");

-- CreateIndex
CREATE INDEX "PersonalSavingsContribution_planId_idx" ON "PersonalSavingsContribution"("planId");

-- CreateIndex
CREATE INDEX "PersonalSavingsContribution_bankAccountId_idx" ON "PersonalSavingsContribution"("bankAccountId");

-- CreateIndex
CREATE INDEX "PersonalSavingsPeriod_planId_date_idx" ON "PersonalSavingsPeriod"("planId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "PersonalSavingsPeriod_planId_key_key" ON "PersonalSavingsPeriod"("planId", "key");

-- CreateIndex
CREATE INDEX "PersonalPortfolioTransaction_savingsPeriodId_idx" ON "PersonalPortfolioTransaction"("savingsPeriodId");

-- AddForeignKey
ALTER TABLE "PersonalPortfolioTransaction" ADD CONSTRAINT "PersonalPortfolioTransaction_savingsPeriodId_fkey" FOREIGN KEY ("savingsPeriodId") REFERENCES "PersonalSavingsPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsPlan" ADD CONSTRAINT "PersonalSavingsPlan_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "PersonalPortfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsPlan" ADD CONSTRAINT "PersonalSavingsPlan_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsPlan" ADD CONSTRAINT "PersonalSavingsPlan_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "BankAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsPlan" ADD CONSTRAINT "PersonalSavingsPlan_maturityPortfolioId_fkey" FOREIGN KEY ("maturityPortfolioId") REFERENCES "PersonalPortfolio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsPlan" ADD CONSTRAINT "PersonalSavingsPlan_payoutPortfolioId_fkey" FOREIGN KEY ("payoutPortfolioId") REFERENCES "PersonalPortfolio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsRate" ADD CONSTRAINT "PersonalSavingsRate_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PersonalSavingsPlan"("portfolioId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsContribution" ADD CONSTRAINT "PersonalSavingsContribution_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PersonalSavingsPlan"("portfolioId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsContribution" ADD CONSTRAINT "PersonalSavingsContribution_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES "BankAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalSavingsPeriod" ADD CONSTRAINT "PersonalSavingsPeriod_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PersonalSavingsPlan"("portfolioId") ON DELETE CASCADE ON UPDATE CASCADE;
