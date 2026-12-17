-- AlterTable
ALTER TABLE "SimulationRun" ADD COLUMN     "drawdownCurve" JSONB,
ADD COLUMN     "exitBreakdown" JSONB,
ADD COLUMN     "tradeDistribution" JSONB;
