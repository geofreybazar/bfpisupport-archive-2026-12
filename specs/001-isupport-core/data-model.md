# Data Model: BFP iSUPPORT Core Platform

| | |
|---|---|
| **Status** | Approved by PO 2026-11-25 |
| **Date** | 2026-11-25 |
| **Source** | [spec.md § Key Entities](spec.md) · [research.md](research.md) |

These are conventions, not a final Prisma schema. The schema is written in implementation and split
across `backend/prisma/models/*.prisma`, as in FIIS.

- Primary keys are `id`. Ids are `uuid` (v7, so they are time-ordered) for user-facing and high-volume
  tables (tickets, messages, attachments, events and notifications), so no ids can be guessed. Small
  reference tables use `int` identity.
- Every table has `createdAt timestamptz default now()`. Mutable tables also have `updatedAt`.
- **Soft delete:** users, offices, units, teams, systems and categories are never hard-deleted. They have
  `isActive` and `deactivatedAt`, because history refers to them.
- Enums are PostgreSQL enums, mirrored in `@isupport/shared`.
- Where something is only needed from release P2 or P3, it is marked, and it **arrives with that phase's
  migration** (expand → migrate → contract), not earlier (YAGNI).

```
Office 1─* Office (parent)        Office 1─* Unit        Office 1─* User        Office 1─* SupportTeam
User *─* Role (UserRole)          SupportTeam 1─* TeamMember *─1 User           SupportTeam 1─1? User (lead)
InformationSystem *─1 Office (owner)   InformationSystem *─1? SupportTeam (default)
Ticket *─1 User (requester)  *─1 Office (at submission)  *─1 Category  *─1 InformationSystem
Ticket *─1? SupportTeam  *─1? User (assignee)   Ticket 1─* Message  1─* Attachment  1─* TicketEvent
Ticket *─* Ticket (TicketLink)    Ticket 1─* Notification *─1 User    Notification 1─* EmailOutbox
```

---

## 1. Organisation and identity

### Office (FR-062)
| Field | Type | Rules |
|---|---|---|
| id | int | |
| code | text, unique | Upper-case, 2–20 characters; used in bulk import |
| name | text | 2–150 characters |
| level | enum `OfficeLevel` | `NHQ`, `REGIONAL`, `DISTRICT_PROVINCIAL`, `CITY_MUNICIPAL_STATION` |
| parentId | int? → Office | Null only for NHQ. The level must be the parent's level plus one (FIIS hierarchy validator) |
| path | text | Materialised `/1/7/23/`, kept by the service and never sent by clients (R-09). Index `path text_pattern_ops` |
| isActive, deactivatedAt | | Deactivation is allowed only with no active child offices and no active users |

### Unit
`id`, `officeId → Office`, `name` (unique per office), `isActive`. Units are labels inside an office and
do not affect scope.

### User (FR-064–FR-066, FR-068)
| Field | Type | Rules |
|---|---|---|
| id | uuid | |
| email | citext, unique | Official email; used for sign-in and resets |
| firstName, middleName?, lastName | text | Middle name optional |
| rankOrPosition | text | FR-066 |
| officeId → Office, unitId? → Unit | | The unit must belong to the office |
| contactNumber? | text | PH mobile or landline format |
| status | enum `UserStatus` | `ACTIVE`, `DEACTIVATED` |
| deactivatedAt? | | |

FR-066 allows **no other personal fields**.

**Credential** (1:1, the identity port of R-05) holds:
- `passwordHash`
- `mustChangePassword`
- `failedAttempts`
- `lockedUntil?`
- `passwordChangedAt`
- `mfaSecretEnc?`
- `mfaEnabledAt?`

It sits in a separate table so an SSO implementation can drop it without touching `User`.

### UserRole (FR-061)
`(userId, role)` is the primary key. `role` is the enum `Role`, one of `REQUESTER`, `TRIAGE_OFFICER`,
`SUPPORT_AGENT`, `TEAM_LEAD`, `SYSTEM_OWNER`, `ADMINISTRATOR`, `MANAGEMENT` and `AUDITOR`.
- Every user has `REQUESTER` implicitly; the role is stored, and the import adds it.
- The scope of every role is the user's office subtree (FR-052).

### Session tables
| Table | Fields |
|---|---|
| RefreshToken | `id`, `userId`, `familyId`, `tokenHash` (unique), `expiresAt`, `rotatedAt?`, `revokedAt?`, `userAgent?`. Reuse of a token with `rotatedAt` set revokes the whole family (R-05) |
| PasswordToken | `id`, `userId`, `purpose` (`RESET` or `INITIAL_SET`), `tokenHash` unique, `expiresAt`, `usedAt?` |
| MfaRecoveryCode | `id`, `userId`, `codeHash`, `usedAt?` |

## 2. Support structure and catalogue

### SupportTeam (FR-067)
| Field | Rules |
|---|---|
| `id` | |
| `name` | Unique |
| `officeId` → Office | |
| `tier` | 1–3, where 1 is helpdesk |
| `leadUserId?` → User | Must be a member holding `TEAM_LEAD` |
| `isActive` | |

### TeamMember
`(teamId, userId)` is the primary key, plus `joinedAt`. The member must hold `SUPPORT_AGENT` or
`TEAM_LEAD`.

### InformationSystem (catalog entry, FR-067)
| Field | Rules |
|---|---|
| `id` | |
| `name` | Unique |
| `description` | |
| `ownerOfficeId` → Office | Its users holding `SYSTEM_OWNER` are the System Owners |
| `defaultTeamId?` → SupportTeam | Null routes the ticket to Triage (FR-023) |
| `isActive` | |

### Category (FR-002)
`id`, `name` (unique), `description` (the one-liner on the form), `handlingType` (enum `HandlingType`:
`INCIDENT`, `REQUEST` or `INQUIRY`), `descriptionPrompt` (the per-category template in IA §4.2),
`isComplaint` (shows the FR-003 notice), `sortOrder` and `isActive`. The eight categories in FR-002 are
seeded.

### Setting
`key` (text primary key), `value` (jsonb, validated by a per-key Zod schema in `shared/settings.ts`),
`updatedById` and `updatedAt`. P1 keys:
- `ticket.autoCloseResolvedDays` (7)
- `ticket.autoClosePendingDays` (14)
- `ticket.pendingReminderDaysBefore` (2)
- `ticket.reopenWindowDays` (7)
- `ticket.submissionRateLimitPerHour` (10)
- `attachment.maxBytes` (10485760)
- `attachment.maxPerMessage` (5)
- `attachment.maxPerTicket` (20)
- `attachment.allowedKinds`
- `security.lockoutThreshold` (5)
- `security.lockoutMinutes` (15)
- `security.mfaRequiredForAdmins` (true)
- `priority.definitions` (the text for each level, FR-021)

## 3. Tickets

### Ticket
| Field | Type | Rules |
|---|---|---|
| id | uuid | |
| referenceNumber | text, unique | `ISP-YYYY-NNNNNN` (R-10) |
| requesterId → User | | Set from the session, never from the body |
| officeId → Office | | The requester's office **at submission**; never changes (edge case) |
| categoryId → Category, systemId? → InformationSystem | | Must be active **at submission**. A null system means "I'm not sure" and routes to triage |
| categoryNameSnapshot, systemNameSnapshot? | text | Name as filed (edge case: catalog renamed) |
| subject | text | 5–120 characters, trimmed |
| description | text | 10–5,000 characters; plain text, rendered escaped (XSS) |
| requesterUrgency? | enum `Priority` | FR-021: advisory only |
| priority? | enum `Priority` | `LOW`, `MEDIUM`, `HIGH` or `CRITICAL`. Set only by support roles; null until triaged |
| status | enum `TicketStatus` | `SUBMITTED`, `ASSIGNED`, `IN_PROGRESS`, `PENDING_USER_RESPONSE`, `RESOLVED`, `CLOSED`, `REJECTED` |
| teamId? → SupportTeam, assigneeId? → User | | The assignee must be a member of the team |
| needsTriage | bool | True when there is no default team, or a triage officer flagged it |
| needsReassignment | bool, default false | Set when the assignee is deactivated or changes office; cleared on reassign (edge case: assignee leaves) |
| rejectionReason? | enum `RejectionReason` + `rejectionNote?` (1–1,000 characters) | `DUPLICATE`, `OUT_OF_SCOPE`, `INSUFFICIENT_INFORMATION`, `SPAM`, `OTHER`. Required when `REJECTED`; `rejectionNote` is required when the reason is `OTHER` (PO decision 2026-12-03) |
| resolutionSummary? | text | Required to enter `RESOLVED` (FR-025, US-3 scenario 4); 10–5,000 characters |
| decision? (P2), decisionRationale? (P2) | enum `RequestDecision` | FR-072. `decisionRationale` 1–1,000 characters |
| reopenCount | int, default 0 | FR-032 |
| relatedToTicketId? → Ticket | | Set when the ticket is created from a Closed one (US-4 scenario 4) |
| submittedAt, firstResponseAt?, resolvedAt?, closedAt?, pendingSince? | timestamptz | `firstResponseAt` is set once (FR-033) |
| closedBy? | enum | `REQUESTER`, `AUTO_RESOLVED`, `AUTO_PENDING` |
| pendingReminderSentAt? | timestamptz | When the pending auto-close reminder went out, so it is sent once; cleared when the ticket waits again (FR-035; added in T114) |
| version | int | Optimistic lock (R-13) |
| searchVector | tsvector, generated | GIN index (R-15) |

**Indexes:**
- `(requesterId, submittedAt desc)`
- `(teamId, status, updatedAt desc)`
- `(assigneeId, status)`
- `(officeId, status)`
- `(needsTriage) where needsTriage`
- `(teamId) where needsReassignment`
- `(status, resolvedAt)`
- `(status, pendingSince)`
- `(systemId, submittedAt)`
- `(categoryId, submittedAt)`

### State transitions (FR-030/031, R-14)

```
SUBMITTED ─assign─► ASSIGNED ─start─► IN_PROGRESS ─await_requester─► PENDING_USER_RESPONSE
    │                   │                 ▲   │                            │
    └──reject──► REJECTED ◄──reject───────┘   │ ◄─requester_reply/resume──┘
                                              ├─resolve─► RESOLVED ─confirm/auto_close─► CLOSED
                                              │              │
                                              └◄──reopen─────┘ (requester, within the reopen window)
                     PENDING_USER_RESPONSE ─auto_close_pending─► CLOSED
```

| Action | From → To | Actor relation | Required input | Side effects |
|---|---|---|---|---|
| `assign` | SUBMITTED → ASSIGNED | triage, teamLead | teamId, assigneeId?, priority | Notifies the team or assignee |
| `reassign` | ASSIGNED/IN_PROGRESS/PENDING → same | triage, teamLead | teamId?, assigneeId?, reason | Event, plus a notification to the new assignee |
| `escalate` | any open status → same | assignee, teamLead, triage | reason, plus a higher priority **or** a higher-tier team **or** the lead | Event, plus notifications to the lead and the new team |
| `setPriority` | any open status → same | triage, teamLead, assignee | priority | Event |
| `reject` | SUBMITTED/ASSIGNED → REJECTED | triage, teamLead | reason, note?, duplicateOfId? | A link if duplicate; the requester is notified |
| `start` | ASSIGNED → IN_PROGRESS | assignee, teamLead | | Sets `firstResponseAt` if null |
| `awaitRequester` | IN_PROGRESS → PENDING | assignee | public message | Sets `pendingSince` and `firstResponseAt` if null |
| `resume` | PENDING → IN_PROGRESS | assignee, **or the system on a requester reply** | | Clears `pendingSince` |
| `resolve` | IN_PROGRESS → RESOLVED | assignee, teamLead | resolutionSummary | Sets `resolvedAt`; the requester is notified with the summary |
| `confirm` | RESOLVED → CLOSED | requester | | `closedBy=REQUESTER` |
| `reopen` | RESOLVED → IN_PROGRESS | requester, while `now < resolvedAt + reopenWindowDays` | reason | Increments `reopenCount`; the same assignee is notified |
| `autoClose` | RESOLVED → CLOSED | system, after `autoCloseResolvedDays` | | Event `AUTO_CLOSED` |
| `autoClosePending` | PENDING → CLOSED | system, after `autoClosePendingDays` | | A reminder is sent `pendingReminderDaysBefore` days earlier |

- `firstResponseAt` is also set by the **first public reply from support** in any status (FR-033).
  `assign`, `reassign`, `setPriority` and `reclassify` do **not** set it: they are not requester-visible
  support actions.
- The `reason` inputs of `reassign`, `escalate` and `reopen` are 1–1,000 characters.
- Day periods are exact: `reopen` is allowed while `now < resolvedAt + reopenWindowDays × 24 h`, and
  `autoClose` runs when `now ≥ resolvedAt + autoCloseResolvedDays × 24 h` (R-16).
- **Bulk actions** take at most 100 tickets. Each item is checked on its own; failures (stale version,
  invalid transition, out of scope) are reported per item and skipped, and the successful items are
  committed together.
- **Closed and Rejected tickets are read-only**: no messages, attachments or transitions, only redaction
  (FR-034, R-18).

### Message (FR-041)
| Field | Rules |
|---|---|
| `id` | uuid |
| `ticketId` | |
| `authorId` | |
| `kind` | Enum `MessageKind`: `PUBLIC_REPLY` or `INTERNAL_NOTE`. A requester can only create `PUBLIC_REPLY`. The server sets it **from the request's validated enum with a role check**, never from the client alone |
| `body` | 1–5,000 characters, plain text |
| `redactedAt?`, `redactedById?` | Set when the message is redacted |

Index `(ticketId, createdAt)`.

### Attachment (FR-005, R-11)
| Field | Rules |
|---|---|
| `id` | uuid |
| `uploaderId` | |
| `ticketId?` | |
| `messageId?` | Null while the file is staged |
| `storageKey` | Random and unique; never exposed |
| `originalName` | Sanitised display name |
| `mimeType` | **Detected** by content, not declared |
| `sizeBytes` | |
| `sha256` | |
| `scanStatus` | Enum: `PENDING_SCAN`, `CLEAN` or `INFECTED`. Only `CLEAN` files can be attached and downloaded |
| `stagedExpiresAt?` | |
| `redactedAt?` | The file is removed from storage when set |

### TicketEvent (FR-008, immutable)
| Field | Notes |
|---|---|
| `id` | uuid |
| `ticketId` | |
| `actorId?` | Null means the system |
| `type` | Enum: `SUBMITTED`, `ROUTED`, `ASSIGNED`, `REASSIGNED`, `PRIORITY_CHANGED`, `CATEGORY_CHANGED`, `SYSTEM_CHANGED`, `STATUS_CHANGED`, `ESCALATED`, `REOPENED`, `AUTO_CLOSED`, `MESSAGE_ADDED`, `ATTACHMENT_ADDED`, `LINKED`, `REDACTED`, `DECISION_RECORDED` (P2) |
| `fromStatus?`, `toStatus?` | |
| `data` | jsonb with an allow-listed payload per type, Zod-typed in `shared/` |
| `visibleToRequester` | bool; computed at write time from the type and the message kind |

Append-only: there is no update or delete path, and a database trigger enforces this as for audit
(R-17). The requester's timeline filters on `visibleToRequester`, and never shows the assignee's name
(FR-069a): the projection replaces any user reference with the team name.

### TicketLink (FR-024)
`(fromTicketId, toTicketId, type)` is the primary key. `type` is `DUPLICATE_OF` or `RELATED_TO`. The
table also holds `createdById`. A ticket cannot link to itself. `DUPLICATE_OF` is only written by a
`reject` with reason `DUPLICATE`, and bulk reject creates one link per ticket in a single transaction.

### TicketNumberCounter
`year` int primary key, `lastValue` int (R-10).

## 4. Notifications (FR-040–045, R-12)

| Table | Fields |
|---|---|
| Notification | `id` uuid, `userId`, `ticketId?`, `eventId` → TicketEvent, `type` (enum, which mirrors the FR-040 events), `title` (pre-rendered, minimal), `readAt?`. Index `(userId, readAt, createdAt desc)` |
| EmailOutbox | `id`, `notificationId?`, `toUserId`, `template` (enum), `payload` jsonb (ref number, event, link, **no content**), `status` (`PENDING`, `SENDING`, `SENT`, `FAILED`, `EXPIRED`), `attempts`, `nextAttemptAt`, `lastError?` (truncated, no PII), `sentAt?`. Unique `(notificationId)` or `(template, toUserId, dedupeKey)`. Index `(status, nextAttemptAt)` |
| NotificationPreference (P2, FR-045) | `(userId, type)` primary key, `emailEnabled` |

## 5. Audit (FR-060, R-17)

**AuditEntry** (append-only; UPDATE and DELETE are revoked, and a trigger enforces it):

| Field | Notes |
|---|---|
| `id` | bigint identity |
| `occurredAt` | |
| `actorId?` | |
| `actorEmailHash?` | Used for unknown-user sign-in failures |
| `action` | Enum, for example `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_LOCKED`, `AUTH_PASSWORD_CHANGED`, `AUTH_PASSWORD_RESET`, `AUTH_MFA_*`, `USER_*`, `ROLE_*`, `OFFICE_*`, `TEAM_*`, `SYSTEM_*`, `CATEGORY_*`, `SETTING_CHANGED`, `TICKET_<action>`, `ATTACHMENT_DOWNLOADED`, `CONTENT_REDACTED`, `USER_IMPORT_BATCH` |
| `targetType`, `targetId` | |
| `officeId?` | Used to scope the audit viewer |
| `before?`, `after?` | jsonb with allow-listed fields only |
| `ipAddress?` | |
| `requestId` | |

Indexes: `(occurredAt desc)`, `(actorId, occurredAt)`, `(action, occurredAt)` and `(targetType,
targetId)`.

## 6. Later phases (schema arrives with that phase)

| Phase | Entity / fields |
|---|---|
| P2 SLA (FR-070/071) | **SlaPolicy**: `priority` (primary key), `firstResponseMinutes`, `resolutionMinutes`, `use24x7`. **Holiday**: `date` (primary key), `name`. **BusinessHours** in Setting. Ticket fields: `responseDueAt?`, `resolutionDueAt?`, `slaPausedMs`, `slaAtRiskNotifiedAt?`, `slaBreachedAt?` |
| P2 Decisions (FR-072) | Ticket `decision`, `decisionRationale`, `decidedById`, `decidedAt` |
| P2 Reports (FR-051) | No new tables. Queries over Ticket and TicketEvent use the indexes above; a materialised daily rollup is added only if NFR-003's 10 s target is missed |
| P3 Feedback (FR-073) | **SatisfactionRating**: `ticketId` (primary key, so one per ticket), `rating` 1–5, `comment?` up to 1,000 characters |
| P3 Knowledge base (FR-074) | **KnowledgeArticle**: `id`, `slug` unique, `title`, `body` (Markdown, sanitised on render), `status` (`DRAFT`, `PUBLISHED` or `RETIRED`), `systemIds[]`, `categoryIds[]`, `searchVector` |

## 7. Volume check (NFR-003/004)

The design load is about 300,000 tickets over 5 years, roughly 3 million events, 1.5 million messages and
35,000 users. Every list path above has a composite index led by its scope or preset column. The audit
table will be the largest, at an estimated 20 million rows over 5 years. Its `occurredAt` index plus a
date-range requirement on the audit viewer keep queries bounded. Partitioning by year is the documented
upgrade path, marked `shortcut:` in the migration.
