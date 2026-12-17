-- AlterTable
ALTER TABLE "SimulationRun" ADD COLUMN     "afterExit" JSONB,
ADD COLUMN     "exitCards" JSONB,
ADD COLUMN     "exitMatrix" JSONB,
ADD COLUMN     "exitTable" JSONB,
ADD COLUMN     "stopStreaks" JSONB,
ADD COLUMN     "stopsMonthly" JSONB;
