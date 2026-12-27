-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "lockedUntil" DATE,
ADD COLUMN     "stockCostMethod" TEXT NOT NULL DEFAULT 'average';

-- AlterTable
ALTER TABLE "CompanyPayment" ADD COLUMN     "recurringId" TEXT,
ADD COLUMN     "recurringPeriod" TEXT;

-- AlterTable
ALTER TABLE "CompanyStockMovement" ADD COLUMN     "productionId" TEXT;

-- CreateTable
CREATE TABLE "CompanyInvoice" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "supplierId" TEXT,
    "number" TEXT NOT NULL,
    "issueDate" DATE NOT NULL,
    "dueDate" DATE,
    "currencyId" TEXT NOT NULL,
    "netAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "paidAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'open',
    "notes" TEXT,
    "softwareId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyInvoiceLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "itemId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL DEFAULT 1,
    "unitPrice" DECIMAL(65,30) NOT NULL,
    "netAmount" DECIMAL(65,30) NOT NULL,
    "taxId" TEXT,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(65,30) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CompanyInvoiceLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyInvoicePayment" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyInvoicePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyAuditEvent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "userId" TEXT,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "label" TEXT,
    "changes" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyAuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyRecurringPayment" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "paymentType" TEXT NOT NULL,
    "supplierId" TEXT,
    "amount" DECIMAL(65,30) NOT NULL,
    "currencyId" TEXT NOT NULL,
    "fromBankAccountId" TEXT,
    "toBankAccountId" TEXT,
    "intervalMonths" INTEGER NOT NULL DEFAULT 1,
    "dayOfMonth" INTEGER NOT NULL DEFAULT 1,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "softwareId" TEXT,
    "softwareCategory" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyRecurringPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyBudget" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "paymentType" TEXT NOT NULL DEFAULT 'pay',
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'all',
    "supplierId" TEXT,
    "supplierGroupId" TEXT,
    "softwareId" TEXT,
    "amount" DECIMAL(65,30) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyDocument" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "storageProvider" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyAssetUsage" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "hours" DECIMAL(65,30) NOT NULL,
    "note" TEXT,
    "productionId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyAssetUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyProduction" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "outputItemId" TEXT NOT NULL,
    "outputQuantity" DECIMAL(65,30) NOT NULL,
    "laborCost" DECIMAL(65,30),
    "totalCost" DECIMAL(65,30),
    "unitCost" DECIMAL(65,30),
    "status" TEXT NOT NULL DEFAULT 'draft',
    "notes" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyProduction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyProductionInput" (
    "id" TEXT NOT NULL,
    "productionId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "quantity" DECIMAL(65,30) NOT NULL,

    CONSTRAINT "CompanyProductionInput_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CompanyInvoice_companyId_status_dueDate_idx" ON "CompanyInvoice"("companyId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "CompanyInvoice_supplierId_idx" ON "CompanyInvoice"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyInvoice_companyId_direction_supplierId_number_key" ON "CompanyInvoice"("companyId", "direction", "supplierId", "number");

-- CreateIndex
CREATE INDEX "CompanyInvoiceLine_invoiceId_idx" ON "CompanyInvoiceLine"("invoiceId");

-- CreateIndex
CREATE INDEX "CompanyInvoicePayment_paymentId_idx" ON "CompanyInvoicePayment"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyInvoicePayment_invoiceId_paymentId_key" ON "CompanyInvoicePayment"("invoiceId", "paymentId");

-- CreateIndex
CREATE INDEX "CompanyAuditEvent_companyId_createdAt_idx" ON "CompanyAuditEvent"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "CompanyAuditEvent_companyId_entity_entityId_idx" ON "CompanyAuditEvent"("companyId", "entity", "entityId");

-- CreateIndex
CREATE INDEX "CompanyRecurringPayment_companyId_status_idx" ON "CompanyRecurringPayment"("companyId", "status");

-- CreateIndex
CREATE INDEX "CompanyBudget_companyId_periodStart_idx" ON "CompanyBudget"("companyId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyDocument_storageKey_key" ON "CompanyDocument"("storageKey");

-- CreateIndex
CREATE INDEX "CompanyDocument_companyId_entityType_entityId_idx" ON "CompanyDocument"("companyId", "entityType", "entityId");

-- CreateIndex
CREATE INDEX "CompanyAssetUsage_assetId_date_idx" ON "CompanyAssetUsage"("assetId", "date");

-- CreateIndex
CREATE INDEX "CompanyAssetUsage_productionId_idx" ON "CompanyAssetUsage"("productionId");

-- CreateIndex
CREATE INDEX "CompanyProduction_companyId_date_idx" ON "CompanyProduction"("companyId", "date");

-- CreateIndex
CREATE INDEX "CompanyProductionInput_productionId_idx" ON "CompanyProductionInput"("productionId");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyPayment_recurringId_recurringPeriod_key" ON "CompanyPayment"("recurringId", "recurringPeriod");

-- CreateIndex
CREATE INDEX "CompanyStockMovement_productionId_idx" ON "CompanyStockMovement"("productionId");

-- AddForeignKey
ALTER TABLE "CompanyPayment" ADD CONSTRAINT "CompanyPayment_recurringId_fkey" FOREIGN KEY ("recurringId") REFERENCES "CompanyRecurringPayment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyStockMovement" ADD CONSTRAINT "CompanyStockMovement_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "CompanyProduction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoice" ADD CONSTRAINT "CompanyInvoice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoice" ADD CONSTRAINT "CompanyInvoice_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "CompanySupplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoice" ADD CONSTRAINT "CompanyInvoice_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoice" ADD CONSTRAINT "CompanyInvoice_softwareId_fkey" FOREIGN KEY ("softwareId") REFERENCES "CompanySoftware"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoice" ADD CONSTRAINT "CompanyInvoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoiceLine" ADD CONSTRAINT "CompanyInvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "CompanyInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoiceLine" ADD CONSTRAINT "CompanyInvoiceLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "CompanyItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoiceLine" ADD CONSTRAINT "CompanyInvoiceLine_taxId_fkey" FOREIGN KEY ("taxId") REFERENCES "Tax"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoicePayment" ADD CONSTRAINT "CompanyInvoicePayment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "CompanyInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyInvoicePayment" ADD CONSTRAINT "CompanyInvoicePayment_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "CompanyPayment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyAuditEvent" ADD CONSTRAINT "CompanyAuditEvent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyAuditEvent" ADD CONSTRAINT "CompanyAuditEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyRecurringPayment" ADD CONSTRAINT "CompanyRecurringPayment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyRecurringPayment" ADD CONSTRAINT "CompanyRecurringPayment_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "CompanySupplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyRecurringPayment" ADD CONSTRAINT "CompanyRecurringPayment_currencyId_fkey" FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyRecurringPayment" ADD CONSTRAINT "CompanyRecurringPayment_softwareId_fkey" FOREIGN KEY ("softwareId") REFERENCES "CompanySoftware"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyRecurringPayment" ADD CONSTRAINT "CompanyRecurringPayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyBudget" ADD CONSTRAINT "CompanyBudget_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyBudget" ADD CONSTRAINT "CompanyBudget_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyDocument" ADD CONSTRAINT "CompanyDocument_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyDocument" ADD CONSTRAINT "CompanyDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyAssetUsage" ADD CONSTRAINT "CompanyAssetUsage_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "CompanyAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyAssetUsage" ADD CONSTRAINT "CompanyAssetUsage_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "CompanyProduction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyProduction" ADD CONSTRAINT "CompanyProduction_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyProduction" ADD CONSTRAINT "CompanyProduction_outputItemId_fkey" FOREIGN KEY ("outputItemId") REFERENCES "CompanyItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyProduction" ADD CONSTRAINT "CompanyProduction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyProductionInput" ADD CONSTRAINT "CompanyProductionInput_productionId_fkey" FOREIGN KEY ("productionId") REFERENCES "CompanyProduction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyProductionInput" ADD CONSTRAINT "CompanyProductionInput_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "CompanyItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
