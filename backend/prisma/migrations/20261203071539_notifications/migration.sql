-- Hand-trimmed: Prisma's diff also tried to drop the searchVector GIN index (Unsupported column).
-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('TICKET_RECEIVED', 'TICKET_ROUTED_TO_TEAM', 'TICKET_NEEDS_TRIAGE', 'TICKET_ASSIGNED', 'TICKET_REASSIGNED_AWAY', 'TICKET_STATUS_CHANGED', 'TICKET_PUBLIC_REPLY', 'TICKET_REQUESTER_REPLY', 'TICKET_RESOLVED', 'TICKET_REOPENED', 'TICKET_ESCALATED', 'TICKET_PENDING_REMINDER', 'TICKET_AUTO_CLOSED', 'ASSIGNMENTS_NEED_REASSIGNMENT', 'ACCOUNT_PASSWORD_SET_LINK', 'ACCOUNT_PASSWORD_RESET_LINK', 'ACCOUNT_PASSWORD_CHANGED', 'ACCOUNT_LOCKED');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED', 'EXPIRED');


-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "ticketId" UUID,
    "dedupeKey" VARCHAR(120) NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "readAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailOutbox" (
    "id" UUID NOT NULL,
    "notificationId" UUID,
    "toUserId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "dedupeKey" VARCHAR(120) NOT NULL,
    "payload" JSONB NOT NULL,
    "ticketId" UUID,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastError" VARCHAR(300),
    "sentAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailOutbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_createdAt_idx" ON "Notification"("userId", "readAt", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Notification_dedupeKey_userId_key" ON "Notification"("dedupeKey", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailOutbox_notificationId_key" ON "EmailOutbox"("notificationId");

-- CreateIndex
CREATE INDEX "EmailOutbox_status_nextAttemptAt_idx" ON "EmailOutbox"("status", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailOutbox_type_toUserId_dedupeKey_key" ON "EmailOutbox"("type", "toUserId", "dedupeKey");

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailOutbox" ADD CONSTRAINT "EmailOutbox_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE SET NULL ON UPDATE CASCADE;
