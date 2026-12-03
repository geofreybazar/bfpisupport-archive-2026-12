# iSUPPORT data model

|                     |                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**          | Tables in §1–§5 **implemented** (migrations up to `20261203120945`). §6 **planned**                                                                     |
| **Updated**         | 2026-12-03                                                                                                                                              |
| **Source of truth** | `backend/prisma/models/*.prisma` and `backend/prisma/migrations/`. Field rules and lifecycle: [data-model.md](../specs/001-isupport-core/data-model.md) |

PostgreSQL 16+. IDs are UUID v7 for people, tickets and their children, and integers for reference
data. Every timestamp is `timestamptz` in UTC. Reference data is deactivated (`isActive`,
`deactivatedAt`), never deleted, so history keeps its links.

## 1. Organisation and identity (`organization.prisma`, `identity.prisma`)

| Table             | Holds                                                                                                                        | Notes                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `Office`          | NHQ → Regional → District/Provincial → City/Municipal Station tree                                                           | `path` like `/1/7/42/` makes "this office and below" one `LIKE` ([ADR-003](adr/ADR-003-materialised-office-path.md)) |
| `Unit`            | Sections inside an office                                                                                                    | Unique name per office                                                                                               |
| `User`            | Personnel: name, rank or position, office, unit, contact, status                                                             | `email` is `citext` (case-insensitive unique)                                                                        |
| `UserRole`        | One row per role held: Requester, Triage Officer, Support Agent, Team Lead, System Owner, Administrator, Management, Auditor | A user may hold several                                                                                              |
| `Credential`      | bcrypt hash, must-change flag, failed attempts and lock, encrypted TOTP secret                                               | One per user                                                                                                         |
| `RefreshToken`    | Hashed refresh tokens grouped in a family                                                                                    | Reuse of a rotated token revokes the family                                                                          |
| `PasswordToken`   | Hashed one-time links for initial password set and reset                                                                     | Single use, expiring                                                                                                 |
| `MfaRecoveryCode` | Hashed admin MFA recovery codes                                                                                              | Single use                                                                                                           |

## 2. Support structure (`catalog.prisma`, `settings.prisma`)

| Table               | Holds                                                                                   | Notes                                                |
| ------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `SupportTeam`       | Teams that work tickets, with office, tier and lead                                     |                                                      |
| `TeamMember`        | Team ↔ user                                                                             |                                                      |
| `InformationSystem` | BFP systems (FIIS, …) with owner office and default team                                | The default team receives new tickets for the system |
| `Category`          | What kind of ticket: handling type (incident, request, inquiry), prompt, complaint flag | Ordered by `sortOrder`                               |
| `Setting`           | Admin-editable values as JSON by key                                                    | Defaults and validation in `shared/src/settings.ts`  |

## 3. Tickets (`tickets.prisma`)

| Table                  | Holds                                                                                                                                                                                                                         | Notes                                                                                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Ticket`               | Requester, office, category and system (with name snapshots), subject, description, urgency, priority, status, team, assignee, flags, milestones (`submittedAt`, `firstResponseAt`, `resolvedAt`, `closedAt`, `pendingSince`) | `referenceNumber` `ISP-<year>-NNNNNN`; `version` for optimistic concurrency; `searchVector` is a generated `tsvector` over subject and description with a GIN index |
| `Message`              | Public replies and internal notes                                                                                                                                                                                             | Internal notes never leave the API in requester projections; redaction blanks the body and records who and when                                                     |
| `Attachment`           | File metadata: random `storageKey`, original name, sniffed type, size, SHA-256, scan status                                                                                                                                   | Staged on upload, then claimed by a ticket or message within 24 h                                                                                                   |
| `TicketEvent`          | The ticket history (status changes, assignment, routing, messages, links, redaction)                                                                                                                                          | Append-only (trigger); `visibleToRequester` decides what requesters see                                                                                             |
| `TicketLink`           | Duplicate-of and related-to links                                                                                                                                                                                             |                                                                                                                                                                     |
| `TicketNumberCounter`  | Last reference number per year                                                                                                                                                                                                | Incremented in the create transaction                                                                                                                               |
| `TicketIdempotencyKey` | Per-user key for a submitted form                                                                                                                                                                                             | A double submit returns the first ticket                                                                                                                            |

Statuses: Submitted → Assigned → In Progress ⇄ Pending User Response → Resolved → Closed, plus
Rejected. The allowed moves are the table in `backend/src/modules/workflow/domain/transitions.ts`.

Indexes follow the list paths: requester + `submittedAt` (My tickets); `updatedAt DESC` (default sort);
team + status + `updatedAt` (team queue); assignee + status (my queue); office + status (oversight);
status + `resolvedAt` and status + `pendingSince` (auto-close); system or category + `submittedAt`
(reports).

## 4. Notifications (`notifications.prisma`)

| Table          | Holds                                              | Notes                                                                    |
| -------------- | -------------------------------------------------- | ------------------------------------------------------------------------ |
| `Notification` | In-app items per user, read or unread              | Unique per (`dedupeKey`, user), so a retried action never notifies twice |
| `EmailOutbox`  | Emails waiting to send, with attempts and next try | Written in the action's transaction; sent by the `email-outbox` job      |

## 5. Audit (`audit.prisma`)

`AuditEntry`: who (user ID and a hash of their email), what (`AuditAction`), target, office,
before and after values, IP and request ID. Append-only by trigger. Indexed by time, actor + time,
action + time and target. It is the largest table (about 20 million rows over 5 years); yearly
partitioning is the upgrade path if it grows past that.

## 6. Planned (schema arrives with its phase)

| Phase             | Adds                                                                                                                                            |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| P2 SLA            | `SlaPolicy` (per priority: response and resolution minutes, 24/7 flag), `Holiday`, and Ticket due times, paused time, at-risk and breach stamps |
| P2 Decisions      | Ticket `decision`, `decisionRationale`, `decidedById`, `decidedAt`                                                                              |
| P2 Reports        | No new tables at first; a daily rollup only if the 10 s target is missed                                                                        |
| P3 Feedback       | `SatisfactionRating`: one per ticket, rating 1–5, optional comment                                                                              |
| P3 Knowledge base | `KnowledgeArticle`: slug, title, Markdown body, draft/published/retired, linked systems and categories, search vector                           |

## Volume

Measured in T142: 300k tickets, 3M events and 600k messages take about 1 GB, and lists stay well
under 2 s at p95 for 500 users (see [perf/README.md](../perf/README.md)).
