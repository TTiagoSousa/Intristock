-- AlterTable
ALTER TABLE "CompanySoftware" ADD COLUMN     "audience" TEXT,
ADD COLUMN     "color" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "currentVersion" TEXT,
ADD COLUMN     "docsUrl" TEXT,
ADD COLUMN     "license" TEXT,
ADD COLUMN     "ownerId" TEXT,
ADD COLUMN     "startedAt" DATE,
ADD COLUMN     "supportEmail" TEXT,
ADD COLUMN     "tagline" TEXT,
ADD COLUMN     "techStack" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "CompanySoftwareComponent" (
    "id" TEXT NOT NULL,
    "softwareId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'development',
    "url" TEXT,
    "storeUrl" TEXT,
    "version" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanySoftwareComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanySoftwareLabel" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanySoftwareLabel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanySoftwareLabelLink" (
    "softwareId" TEXT NOT NULL,
    "labelId" TEXT NOT NULL,

    CONSTRAINT "CompanySoftwareLabelLink_pkey" PRIMARY KEY ("softwareId","labelId")
);

-- CreateIndex
CREATE INDEX "CompanySoftwareComponent_softwareId_position_idx" ON "CompanySoftwareComponent"("softwareId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "CompanySoftwareLabel_companyId_name_key" ON "CompanySoftwareLabel"("companyId", "name");

-- CreateIndex
CREATE INDEX "CompanySoftwareLabelLink_labelId_idx" ON "CompanySoftwareLabelLink"("labelId");

-- AddForeignKey
ALTER TABLE "CompanySoftware" ADD CONSTRAINT "CompanySoftware_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySoftwareComponent" ADD CONSTRAINT "CompanySoftwareComponent_softwareId_fkey" FOREIGN KEY ("softwareId") REFERENCES "CompanySoftware"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySoftwareLabel" ADD CONSTRAINT "CompanySoftwareLabel_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySoftwareLabelLink" ADD CONSTRAINT "CompanySoftwareLabelLink_softwareId_fkey" FOREIGN KEY ("softwareId") REFERENCES "CompanySoftware"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanySoftwareLabelLink" ADD CONSTRAINT "CompanySoftwareLabelLink_labelId_fkey" FOREIGN KEY ("labelId") REFERENCES "CompanySoftwareLabel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
