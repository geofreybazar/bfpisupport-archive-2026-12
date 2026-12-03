-- FR-035: marks the pending auto-close reminder as sent, so the job sends it once.
-- Hand-trimmed: Prisma's diff also tried to drop the searchVector GIN index and default, which it cannot
-- model (Unsupported column); those must stay.
ALTER TABLE "Ticket" ADD COLUMN "pendingReminderSentAt" TIMESTAMPTZ;
