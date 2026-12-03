-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'PENDING_USER_RESPONSE', 'RESOLVED', 'CLOSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "RejectionReason" AS ENUM ('DUPLICATE', 'OUT_OF_SCOPE', 'INSUFFICIENT_INFORMATION', 'SPAM', 'OTHER');

-- CreateEnum
CREATE TYPE "ClosedBy" AS ENUM ('REQUESTER', 'AUTO_RESOLVED', 'AUTO_PENDING');

-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('PUBLIC_REPLY', 'INTERNAL_NOTE');

-- CreateEnum
CREATE TYPE "ScanStatus" AS ENUM ('PENDING_SCAN', 'CLEAN', 'INFECTED');

-- CreateEnum
CREATE TYPE "TicketEventType" AS ENUM ('SUBMITTED', 'ROUTED', 'ASSIGNED', 'REASSIGNED', 'PRIORITY_CHANGED', 'CATEGORY_CHANGED', 'SYSTEM_CHANGED', 'STATUS_CHANGED', 'ESCALATED', 'REOPENED', 'AUTO_CLOSED', 'MESSAGE_ADDED', 'ATTACHMENT_ADDED', 'LINKED', 'REDACTED');

-- CreateEnum
CREATE TYPE "TicketLinkType" AS ENUM ('DUPLICATE_OF', 'RELATED_TO');

-- CreateTable
CREATE TABLE "Ticket" (
    "id" UUID NOT NULL,
    "referenceNumber" VARCHAR(20) NOT NULL,
    "requesterId" UUID NOT NULL,
    "officeId" INTEGER NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "categoryNameSnapshot" VARCHAR(80) NOT NULL,
    "systemId" INTEGER,
    "systemNameSnapshot" VARCHAR(120),
    "subject" VARCHAR(120) NOT NULL,
    "description" VARCHAR(5000) NOT NULL,
    "requesterUrgency" "Priority",
    "priority" "Priority",
    "status" "TicketStatus" NOT NULL DEFAULT 'SUBMITTED',
    "teamId" INTEGER,
    "assigneeId" UUID,
    "needsTriage" BOOLEAN NOT NULL DEFAULT false,
    "needsReassignment" BOOLEAN NOT NULL DEFAULT false,
    "rejectionReason" "RejectionReason",
    "rejectionNote" VARCHAR(1000),
    "resolutionSummary" VARCHAR(5000),
    "reopenCount" INTEGER NOT NULL DEFAULT 0,
    "relatedToTicketId" UUID,
    "submittedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "firstResponseAt" TIMESTAMPTZ,
    "resolvedAt" TIMESTAMPTZ,
    "closedAt" TIMESTAMPTZ,
    "pendingSince" TIMESTAMPTZ,
    "closedBy" "ClosedBy",
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,
    "searchVector" tsvector,

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "kind" "MessageKind" NOT NULL,
    "body" VARCHAR(5000) NOT NULL,
    "redactedAt" TIMESTAMPTZ,
    "redactedById" UUID,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" UUID NOT NULL,
    "uploaderId" UUID NOT NULL,
    "ticketId" UUID,
    "messageId" UUID,
    "storageKey" VARCHAR(64) NOT NULL,
    "originalName" VARCHAR(200) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "scanStatus" "ScanStatus" NOT NULL,
    "stagedExpiresAt" TIMESTAMPTZ,
    "redactedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketEvent" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "actorId" UUID,
    "type" "TicketEventType" NOT NULL,
    "fromStatus" "TicketStatus",
    "toStatus" "TicketStatus",
    "data" JSONB NOT NULL DEFAULT '{}',
    "visibleToRequester" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TicketLink" (
    "fromTicketId" UUID NOT NULL,
    "toTicketId" UUID NOT NULL,
    "type" "TicketLinkType" NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketLink_pkey" PRIMARY KEY ("fromTicketId","toTicketId","type")
);

-- CreateTable
CREATE TABLE "TicketNumberCounter" (
    "year" INTEGER NOT NULL,
    "lastValue" INTEGER NOT NULL,

    CONSTRAINT "TicketNumberCounter_pkey" PRIMARY KEY ("year")
);

-- CreateTable
CREATE TABLE "TicketIdempotencyKey" (
    "userId" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "ticketId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TicketIdempotencyKey_pkey" PRIMARY KEY ("userId","key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Ticket_referenceNumber_key" ON "Ticket"("referenceNumber");

-- CreateIndex
CREATE INDEX "Ticket_requesterId_submittedAt_idx" ON "Ticket"("requesterId", "submittedAt" DESC);

-- CreateIndex
CREATE INDEX "Ticket_teamId_status_updatedAt_idx" ON "Ticket"("teamId", "status", "updatedAt" DESC);

-- CreateIndex
CREATE INDEX "Ticket_assigneeId_status_idx" ON "Ticket"("assigneeId", "status");

-- CreateIndex
CREATE INDEX "Ticket_officeId_status_idx" ON "Ticket"("officeId", "status");

-- CreateIndex
CREATE INDEX "Ticket_status_resolvedAt_idx" ON "Ticket"("status", "resolvedAt");

-- CreateIndex
CREATE INDEX "Ticket_status_pendingSince_idx" ON "Ticket"("status", "pendingSince");

-- CreateIndex
CREATE INDEX "Ticket_systemId_submittedAt_idx" ON "Ticket"("systemId", "submittedAt");

-- CreateIndex
CREATE INDEX "Ticket_categoryId_submittedAt_idx" ON "Ticket"("categoryId", "submittedAt");

-- CreateIndex
CREATE INDEX "Message_ticketId_createdAt_idx" ON "Message"("ticketId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Attachment_storageKey_key" ON "Attachment"("storageKey");

-- CreateIndex
CREATE INDEX "Attachment_ticketId_idx" ON "Attachment"("ticketId");

-- CreateIndex
CREATE INDEX "Attachment_messageId_idx" ON "Attachment"("messageId");

-- CreateIndex
CREATE INDEX "Attachment_uploaderId_stagedExpiresAt_idx" ON "Attachment"("uploaderId", "stagedExpiresAt");

-- CreateIndex
CREATE INDEX "TicketEvent_ticketId_createdAt_idx" ON "TicketEvent"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "TicketLink_toTicketId_idx" ON "TicketLink"("toTicketId");

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_systemId_fkey" FOREIGN KEY ("systemId") REFERENCES "InformationSystem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "SupportTeam"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_relatedToTicketId_fkey" FOREIGN KEY ("relatedToTicketId") REFERENCES "Ticket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketEvent" ADD CONSTRAINT "TicketEvent_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketEvent" ADD CONSTRAINT "TicketEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketLink" ADD CONSTRAINT "TicketLink_fromTicketId_fkey" FOREIGN KEY ("fromTicketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TicketLink" ADD CONSTRAINT "TicketLink_toTicketId_fkey" FOREIGN KEY ("toTicketId") REFERENCES "Ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- R-15: full-text search over subject and description ('simple': mixed English and Filipino, no stemming).
ALTER TABLE "Ticket" DROP COLUMN IF EXISTS "searchVector";
ALTER TABLE "Ticket" ADD COLUMN "searchVector" tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', "subject" || ' ' || "description")) STORED;
CREATE INDEX "Ticket_searchVector_idx" ON "Ticket" USING GIN ("searchVector");

-- data-model §3 partial indexes for the triage queue and reassignment flags.
CREATE INDEX "Ticket_needsTriage_idx" ON "Ticket" ("needsTriage") WHERE "needsTriage";
CREATE INDEX "Ticket_needsReassignment_idx" ON "Ticket" ("teamId") WHERE "needsReassignment";

-- A ticket cannot link to itself (FR-024).
ALTER TABLE "TicketLink" ADD CONSTRAINT "TicketLink_not_self" CHECK ("fromTicketId" <> "toTicketId");

-- The ticket history is append-only (FR-008, R-17), like the audit trail.
REVOKE UPDATE, DELETE ON "TicketEvent" FROM PUBLIC;
CREATE TRIGGER "TicketEvent_append_only"
  BEFORE UPDATE OR DELETE ON "TicketEvent"
  FOR EACH ROW EXECUTE FUNCTION forbid_append_only_change();
