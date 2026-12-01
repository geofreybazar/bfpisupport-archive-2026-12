# ADR-002: Transactional outbox and in-process jobs

- **Status:** Accepted (PO approved plan, 2026-11-25)
- **Source:** research R-02, R-12; constitution §III

## Context
Notifications must never block or roll back a business action (FR-043), and must not be lost if the process
crashes. Auto-close, reminders and (P2) SLA checks need a scheduler. BFP ICT runs one Node process for FIIS.

## Decision
- In-app `Notification` rows and `EmailOutbox` rows are written in the **same transaction** as the change.
- A worker inside the same process (`@nestjs/schedule`) claims outbox rows and scheduled work with
  PostgreSQL `FOR UPDATE SKIP LOCKED`, sends through nodemailer, and retries with backoff.

## Consequences
- No Redis, broker or separate worker. A second instance can be added later without double processing.
- A separate worker process is the upgrade path if job load grows.
