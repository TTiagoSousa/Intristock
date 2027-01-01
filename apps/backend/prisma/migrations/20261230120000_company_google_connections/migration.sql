-- CreateTable
CREATE TABLE "CompanyGoogleConnection" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3),
    "scopes" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'active',
    "lastError" TEXT,
    "rulesRunAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyGoogleConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyEmailRule" (
    "id" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,
    "conditionLogic" TEXT NOT NULL DEFAULT 'all',
    "fromContains" TEXT[],
    "subjectContains" TEXT[],
    "keywords" TEXT[],
    "excludeKeywords" TEXT[],
    "matchType" TEXT NOT NULL DEFAULT 'contains',
    "hasAttachment" BOOLEAN,
    "mailKind" TEXT NOT NULL DEFAULT 'any',
    "markAsRead" BOOLEAN NOT NULL DEFAULT false,
    "markAsImportant" BOOLEAN NOT NULL DEFAULT false,
    "markAsStarred" BOOLEAN NOT NULL DEFAULT false,
    "stopProcessing" BOOLEAN NOT NULL DEFAULT false,
    "removeFromInbox" BOOLEAN NOT NULL DEFAULT false,
    "removeFromInboxAfterDays" INTEGER,
    "removeFromInboxAfterMinutes" INTEGER,
    "removeOnlyIfRead" BOOLEAN NOT NULL DEFAULT false,
    "markAsReadOnRemove" BOOLEAN NOT NULL DEFAULT false,
    "starredExpiresAfterDays" INTEGER,
    "importantExpiresAfterDays" INTEGER,
    "importantExpiresOnStar" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyEmailRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyEmailRuleLabelPath" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "labelMode" TEXT NOT NULL DEFAULT 'all_levels',
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CompanyEmailRuleLabelPath_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CompanyGoogleConnection_companyId_kind_email_key" ON "CompanyGoogleConnection"("companyId", "kind", "email");

-- CreateIndex
CREATE INDEX "CompanyEmailRule_connectionId_order_idx" ON "CompanyEmailRule"("connectionId", "order");

-- CreateIndex
CREATE INDEX "CompanyEmailRuleLabelPath_ruleId_order_idx" ON "CompanyEmailRuleLabelPath"("ruleId", "order");

-- AddForeignKey
ALTER TABLE "CompanyGoogleConnection" ADD CONSTRAINT "CompanyGoogleConnection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyEmailRule" ADD CONSTRAINT "CompanyEmailRule_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "CompanyGoogleConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyEmailRuleLabelPath" ADD CONSTRAINT "CompanyEmailRuleLabelPath_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "CompanyEmailRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
