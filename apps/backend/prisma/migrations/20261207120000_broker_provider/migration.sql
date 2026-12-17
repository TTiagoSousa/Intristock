-- AlterTable
ALTER TABLE "BrokerConnection" ADD COLUMN     "cursors" JSONB,
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'trading212';
