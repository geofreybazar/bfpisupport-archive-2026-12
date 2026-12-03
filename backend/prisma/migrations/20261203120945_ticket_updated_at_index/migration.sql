-- Default list sort (-updatedAt) for broad lists (T142, NFR-003).
CREATE INDEX "Ticket_updatedAt_idx" ON "Ticket"("updatedAt" DESC);
