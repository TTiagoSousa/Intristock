-- AlterTable
ALTER TABLE "SimulationRun" ADD COLUMN     "sessionLiquidity" JSONB,
ADD COLUMN     "sessionMoments" JSONB,
ADD COLUMN     "sessionWeekend" JSONB,
ADD COLUMN     "sessionWork" JSONB,
ADD COLUMN     "sessionWorld" JSONB;
