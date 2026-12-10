-- CreateEnum
CREATE TYPE "PollStatus" AS ENUM ('ACTIVE', 'PASSED', 'FAILED');

-- CreateEnum
CREATE TYPE "VoteChoice" AS ENUM ('YES', 'NO');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'LEAVE_COMMUNITY';
ALTER TYPE "AuditAction" ADD VALUE 'ARCHIVE_EMPTY_COMMUNITY';
ALTER TYPE "AuditAction" ADD VALUE 'PROPOSE_DISSOLVE';
ALTER TYPE "AuditAction" ADD VALUE 'FINALIZE_DISSOLVE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'MEMBER_REMOVED';
ALTER TYPE "NotificationType" ADD VALUE 'ROLE_CHANGED';
ALTER TYPE "NotificationType" ADD VALUE 'DISSOLVE_POLL_PROPOSED';
ALTER TYPE "NotificationType" ADD VALUE 'DISSOLVE_POLL_PASSED';
ALTER TYPE "NotificationType" ADD VALUE 'DISSOLVE_POLL_FAILED';

-- CreateTable
CREATE TABLE "DissolvePoll" (
    "id" TEXT NOT NULL,
    "communityId" TEXT NOT NULL,
    "proposedById" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "PollStatus" NOT NULL,
    "eligibleCount" INTEGER NOT NULL,
    "requiredVotes" INTEGER NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "activeMarker" BOOLEAN,

    CONSTRAINT "DissolvePoll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DissolvePollElector" (
    "pollId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "DissolvePollElector_pkey" PRIMARY KEY ("pollId","userId")
);

-- CreateTable
CREATE TABLE "DissolvePollVote" (
    "id" TEXT NOT NULL,
    "pollId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vote" "VoteChoice" NOT NULL,
    "votedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DissolvePollVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunityArchiveMember" (
    "communityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "CommunityArchiveMember_pkey" PRIMARY KEY ("communityId","userId")
);

-- CreateIndex
CREATE INDEX "DissolvePoll_communityId_status_idx" ON "DissolvePoll"("communityId", "status");

-- CreateIndex
CREATE INDEX "DissolvePoll_status_endsAt_idx" ON "DissolvePoll"("status", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "DissolvePoll_communityId_activeMarker_key" ON "DissolvePoll"("communityId", "activeMarker");

-- CreateIndex
CREATE UNIQUE INDEX "DissolvePollVote_pollId_userId_key" ON "DissolvePollVote"("pollId", "userId");

-- CreateIndex
CREATE INDEX "CommunityArchiveMember_userId_idx" ON "CommunityArchiveMember"("userId");

-- AddForeignKey
ALTER TABLE "DissolvePoll" ADD CONSTRAINT "DissolvePoll_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DissolvePoll" ADD CONSTRAINT "DissolvePoll_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DissolvePollElector" ADD CONSTRAINT "DissolvePollElector_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "DissolvePoll"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DissolvePollElector" ADD CONSTRAINT "DissolvePollElector_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DissolvePollVote" ADD CONSTRAINT "DissolvePollVote_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "DissolvePoll"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DissolvePollVote" ADD CONSTRAINT "DissolvePollVote_pollId_userId_fkey" FOREIGN KEY ("pollId", "userId") REFERENCES "DissolvePollElector"("pollId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityArchiveMember" ADD CONSTRAINT "CommunityArchiveMember_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunityArchiveMember" ADD CONSTRAINT "CommunityArchiveMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
