-- AlterTable
ALTER TABLE "SimulationRun" ADD COLUMN     "entryContext" JSONB,
ADD COLUMN     "entryCorrelation" JSONB,
ADD COLUMN     "entrySetup" JSONB;
