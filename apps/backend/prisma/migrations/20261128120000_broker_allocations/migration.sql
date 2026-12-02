-- AlterTable
ALTER TABLE "PersonalPortfolioTransaction" ADD COLUMN     "allocationPinned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "connectionId" TEXT;

-- CreateTable
CREATE TABLE "BrokerAllocation" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "assetId" TEXT,
    "currencyId" TEXT,
    "portfolioId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrokerAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BrokerAllocation_portfolioId_idx" ON "BrokerAllocation"("portfolioId");

-- CreateIndex
CREATE INDEX "BrokerAllocation_assetId_idx" ON "BrokerAllocation"("assetId");

-- CreateIndex
CREATE INDEX "BrokerAllocation_currencyId_idx" ON "BrokerAllocation"("currencyId");

-- CreateIndex
CREATE UNIQUE INDEX "BrokerAllocation_connectionId_assetId_currencyId_key" ON "BrokerAllocation"("connectionId", "assetId", "currencyId");

-- CreateIndex
CREATE UNIQUE INDEX "PersonalPortfolioTransaction_connectionId_externalId_key" ON "PersonalPortfolioTransaction"("connectionId", "externalId");

-- AddForeignKey
ALTER TABLE "BrokerAllocation" ADD CONSTRAINT "BrokerAllocation_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "BrokerConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerAllocation" ADD CONSTRAINT "BrokerAllocation_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerAllocation" ADD CONSTRAINT "BrokerAllocation_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerAllocation" ADD CONSTRAINT "BrokerAllocation_portfolioId_fkey" FOREIGN KEY ("portfolioId") REFERENCES "PersonalPortfolio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonalPortfolioTransaction" ADD CONSTRAINT "PersonalPortfolioTransaction_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "BrokerConnection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Um de dois: o ativo ou a moeda
ALTER TABLE "BrokerAllocation" ADD CONSTRAINT "BrokerAllocation_asset_or_currency_check" CHECK (("assetId" IS NULL) <> ("currencyId" IS NULL));

-- As que já foram importadas ficam com a ligação do portefólio delas
UPDATE "PersonalPortfolioTransaction" t
SET "connectionId" = p."connectionId"
FROM "PersonalPortfolio" p
WHERE t."portfolioId" = p."id" AND p."connectionId" IS NOT NULL AND t."externalId" IS NOT NULL;
