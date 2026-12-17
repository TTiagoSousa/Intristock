-- AlterTable
ALTER TABLE "PersonalPortfolioTransaction" ADD COLUMN     "groupId" TEXT;

-- CreateIndex
CREATE INDEX "PersonalPortfolioTransaction_groupId_idx" ON "PersonalPortfolioTransaction"("groupId");

-- Os acertos da Bybit passam a levar a conta (duas contas podem ir para o mesmo portefólio manual)
UPDATE "PersonalPortfolioTransaction" t
SET "externalId" = c."externalAccountId" || ':' || t."externalId"
FROM "BrokerConnection" c
WHERE t."connectionId" = c.id
  AND c."provider" = 'bybit'
  AND (t."externalId" LIKE 'opening:%' OR t."externalId" LIKE 'balance:%');
