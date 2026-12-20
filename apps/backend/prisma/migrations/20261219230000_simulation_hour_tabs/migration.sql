-- AlterTable
ALTER TABLE "SimulationRun" ADD COLUMN     "hourByEntry" JSONB,
ADD COLUMN     "hourExit" JSONB,
ADD COLUMN     "hourNight" JSONB,
ADD COLUMN     "hourSeasonality" JSONB,
ADD COLUMN     "hourWeekday" JSONB;
