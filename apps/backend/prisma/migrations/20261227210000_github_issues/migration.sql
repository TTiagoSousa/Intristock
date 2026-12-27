-- AlterTable
ALTER TABLE "GithubConnection" ADD COLUMN     "canWriteIssues" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "GithubRepository" ADD COLUMN     "issuesSyncedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "GithubIssue" (
    "id" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "githubId" BIGINT NOT NULL,
    "number" INTEGER NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'issue',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL,
    "draft" BOOLEAN NOT NULL DEFAULT false,
    "mergedAt" TIMESTAMP(3),
    "labels" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "author" TEXT,
    "assignees" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "comments" INTEGER NOT NULL DEFAULT 0,
    "url" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL,
    "updatedAtGithub" TIMESTAMP(3) NOT NULL,
    "closedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'todo',
    "statusChangedAt" TIMESTAMP(3),
    "statusChangedById" TEXT,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GithubIssue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GithubIssue_companyId_status_idx" ON "GithubIssue"("companyId", "status");

-- CreateIndex
CREATE INDEX "GithubIssue_repositoryId_state_idx" ON "GithubIssue"("repositoryId", "state");

-- CreateIndex
CREATE UNIQUE INDEX "GithubIssue_repositoryId_number_key" ON "GithubIssue"("repositoryId", "number");

-- AddForeignKey
ALTER TABLE "GithubIssue" ADD CONSTRAINT "GithubIssue_repositoryId_fkey" FOREIGN KEY ("repositoryId") REFERENCES "GithubRepository"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GithubIssue" ADD CONSTRAINT "GithubIssue_statusChangedById_fkey" FOREIGN KEY ("statusChangedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
