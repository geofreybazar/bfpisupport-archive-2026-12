# Research & Technical Decisions: BFP iSUPPORT Core Platform

| | |
|---|---|
| **Status** | Approved by PO 2026-11-25; PO-1…PO-6 accepted as recommended (Phase 0 output of `/speckit-plan`) |
| **Date** | 2026-11-25 |
| **Feature** | [spec.md](spec.md) · [plan.md](plan.md) |
| **House-stack reference** | FIIS (`~/projects/fiis/fire_investigation_and_suppression_system`), its installed versions read on 2026-11-25 |

Each decision has the format **Decision / Rationale / Alternatives considered**. Decisions marked
**[PO]** are major decisions under constitution §Governance. They are **recommendations awaiting PO
approval**, and the plan uses the recommended option until the PO decides otherwise. The rest are
engineering decisions within the approved constitution.

---

## R-01 Repository layout: npm workspaces with a shared package

- **Decision:** one repository with three npm workspaces: `backend/`, `frontend/` and `shared/`. The
  shared package is `@isupport/shared` and holds the Zod schemas, enums, the status and priority
  catalogue, and the error codes. `e2e/` holds the Playwright tests. The repository root runs scripts
  only.
- **Rationale:** constitution §IV requires rules that client and server share to live in **one shared
  module**. FIIS has no shared package, and its frontend `interface/` duplicates backend schemas. npm
  workspaces are built into npm, which FIIS already uses, so no new tool is added (§VII).
- **Alternatives considered:**
  - The FIIS layout (two independent npm projects) was rejected because schemas would drift, which §IV forbids.
  - pnpm or Turborepo was rejected as a new tool with no need at this size.
  - A TS path alias into `backend/src` was rejected because it couples the frontend build to backend internals.

## R-02 Runtime topology: one deployable process, like FIIS

- **Decision:** NestJS serves `/api/*` and the built SPA (`frontend/dist`, with an index.html fallback)
  from one Node 24 process, as FIIS does. Scheduled jobs (email outbox, auto-close, reminders, and in P2
  the SLA checks) run **in the same process** with `@nestjs/schedule`. They claim work with PostgreSQL
  `FOR UPDATE SKIP LOCKED`, so a second instance can be added later without double processing.
- **Rationale:** this keeps the modular monolith of §III. One deployable is what BFP ICT already runs
  for FIIS. 500 concurrent users is well within one Node process backed by PostgreSQL.
- **Alternatives considered:**
  - A separate worker process was rejected for now; it is the upgrade path if job load grows.
  - BullMQ with Redis was rejected because it adds an infrastructure component.
  - pg-boss was rejected as a third-party dependency for what roughly 100 lines over `SKIP LOCKED` already gives.

## R-03 Versions (pinned exactly, §VII)

The house versions come from FIIS's installed `node_modules`. New packages use their current registry
versions as of 2026-11-25.

| Area | Package | Version | Source |
|---|---|---|---|
| Runtime | Node.js | 24 LTS (24.22.1 dev) | constitution |
| Language | typescript | 6.0.3 | FIIS |
| Backend | @nestjs/common, core, platform-express, testing | 12.0.3 | FIIS |
| | @nestjs/config 12.0.0 · @nestjs/jwt 12.0.2 · @nestjs/serve-static 12.0.0 · @nestjs/cli 12.0.1 | — | FIIS |
| | prisma, @prisma/client, @prisma/adapter-pg | 7.10.0 | FIIS |
| | pg 8.23.0 · zod 4.6.5 · bcrypt 6.0.0 · cookie-parser 1.4.7 | — | FIIS |
| Frontend | react, react-dom | 19.3.0 | FIIS |
| | vite 8.3.0 · tailwindcss, @tailwindcss/vite 4.3.3 · @base-ui/react 1.8.0 (shadcn base) | — | FIIS |
| | @tanstack/react-query 5.102.8 · react-router 8.4.0 · react-hook-form 7.88.0 · @hookform/resolvers 5.9.1 | — | FIIS |
| | axios 1.20.0 · zustand 5.0.15 · lucide-react 1.46.0 · recharts 3.10.1 (P1 dashboards) · date-fns 4.4.0 | — | FIIS |
| Test/quality | vitest 4.1.11 · supertest 7.2.2 · oxlint 1.83.0 (backend) · eslint 10.10.0 (frontend) · prettier 3.9.7 | — | FIIS |
| **New** | see R-04 | | registry |

**Security patch bumps at install (2026-12-01).** `npm audit` reported high-severity advisories against
some FIIS-pinned versions, so these were raised to the nearest patched release, still pinned exactly:
- `@nestjs/common`, `core`, `platform-express`, `testing` 12.0.3 → **12.6.3** (multer DoS)
- `prisma`, `@prisma/client`, `@prisma/adapter-pg` 7.10.0 → **7.10.1**
- `zod` 4.6.5 → **4.6.7** (memory exhaustion on oversized collections)
- `vite` 8.3.0 → **8.4.0**; `react-router` 8.4.0 → **8.5.3**
- dev only: `vitest` 4.1.12, `eslint` 10.16.0, `typescript-eslint` 8.74.0, `@nestjs/cli` 12.0.15
- `effect` (a transitive dependency of Prisma's config loader and `@hookform/resolvers`) is overridden to
  **3.22.5** in the root `package.json`, because Prisma pins a vulnerable 3.20.0. Remove the override once
  Prisma ships a fixed pin.

Small supporting packages not listed in R-04, all standard companions of approved ones: `jsdom`,
`@testing-library/jest-dom` and `@testing-library/user-event` (component tests), `@types/nodemailer`,
`@types/qrcode`. Frontend additions (2026-12-01): `tailwind-merge` 3.7.2 for the shadcn `cn()` helper; the shadcn
`tailwind.css` variants are **vendored** into `frontend/src/styles/shadcn-variants.css` (MIT) instead of
depending on the shadcn CLI, whose dependency tree carried advisories; `@testing-library/jest-dom` is
pinned to 7.0.1 because 8.x needs Vitest 5; `vitest` is declared at the root so it hoists.

`@nestjs/schedule` was dropped (2026-12-01): the job runner uses plain timers plus a PostgreSQL advisory
lock (`backend/src/modules/jobs/job-runner.ts`), which is all R-02 needs. `npm install` runs install scripts only for `bcrypt`, `prisma` and `@prisma/engines`
(root `allowScripts`).

## R-04 New dependencies **[PO]** (significant ones need approval, §VII)

| Package | Version | Need | Health / licence | Alternative rejected |
|---|---|---|---|---|
| `helmet` | 8.3.0 | Security headers (NFR-002, §II) for an internet-facing app | Very widely used, MIT | Hand-written headers: easy to miss one |
| `@nestjs/throttler` | 6.8.0 | Rate limits on sign-in, reset and submission (FR-010, FR-065b) | First-party Nest, MIT, supports Nest 12 | Hand-rolled limiter |
| `@nestjs/schedule` | 12.0.4 | Cron for the outbox, auto-close and reminders (R-02) | First-party Nest, MIT | pg-boss, BullMQ |
| `nodemailer` | 10.6.1 | SMTP relay delivery (FR-040, FR-065a) | De-facto Node SMTP client, MIT-0 | Hand-written SMTP: unreasonable |
| `csv-parse` | 7.0.3 | Bulk personnel import (FR-064), which must handle quoting and BOM correctly | node-csv project, MIT | Hand-written parser: edge cases |
| `qrcode` (frontend) | 1.5.4 | QR code for TOTP enrolment of admins (FR-065b) | Mature, MIT | Manual key only: worse UX, kept as a fallback |
| `@fontsource-variable/public-sans` | 5.3.0 | Approved typeface, self-hosted with no external font CDN (privacy) | Fontsource, OFL | Google Fonts CDN: third-party request |
| `@playwright/test` (dev) | 1.65.1 | E2E, required by §V | Microsoft, Apache-2.0 | — |
| `@axe-core/playwright` (dev) | 4.14.1 | Automated WCAG checks in E2E (FR-080, SC-007) | Deque, MPL-2.0 | Manual-only audit |
| `@testing-library/react` (dev) | 16.3.3 | Component tests for shared UI (StatusBadge, FormField, the 4 view states) | Standard, MIT | No frontend tests (FIIS has none) |

**Deliberately not added:**
- an argon2 library. bcrypt, already in the house stack, is allowed by §II.
- an OTP library. TOTP (RFC 6238) is about 40 lines on `node:crypto` and is unit-tested against the RFC vectors.
- a timezone library. Asia/Manila is UTC+8 with no DST, so office-hours arithmetic is a pure function.
- a file-type library. The FIIS signature-sniffing approach is extended (R-11).
- a ClamAV npm client. The clamd `INSTREAM` protocol is about 60 lines on `node:net`.

## R-05 Authentication and sessions

- **Decision:** build on the FIIS pattern, hardened for internet exposure:
  - passwords are hashed with bcrypt at cost 12
  - an access JWT lasts 15 minutes and a refresh token 7 days, both in `httpOnly; Secure; SameSite=Strict` cookies
  - refresh tokens are stored as SHA-256 hashes in token **families**; reuse of a rotated token revokes the whole family
  - an account locks for 15 minutes after 5 failed sign-ins (both values configurable)
  - a forced change of the initial password (`mustChangePassword`, as in FIIS)
  - a refresh-token family has an absolute lifetime of 7 days from sign-in; rotation does not extend it
  - sessions are revoked when a password changes, an account is deactivated, or the user's roles or office
    change, so a removed role stops working at the next request
- **Identity port (FR-068):** `IdentityProvider` is an interface whose only implementation is
  `LocalIdentityProvider`. Roles and scope sit in iSUPPORT tables keyed by `userId`, not by the credential
  source, so an SSO provider can replace the local one without touching authorization.
- **Rationale:** it reuses proven house code. Token-family reuse detection covers stolen refresh tokens,
  a real risk once the system is on the internet.
- **Alternatives considered:**
  - Server-side sessions only were rejected because they diverge from the house stack.
  - Argon2id was rejected for now: it is allowed but adds a native dependency, so it stays an upgrade option.

## R-06 Password reset and MFA (FR-065a, FR-065b)

- **Reset:**
  - a 32-byte random token, stored as a SHA-256 hash, valid for 30 minutes and usable once
  - the response is always the same "If an account exists, we have sent a link", returned in constant time
  - every token for the user is invalidated on use
  - administrator reset sets a temporary password plus `mustChangePassword`
- **MFA:**
  - TOTP for accounts holding the Administrator role, with enforcement controlled by the setting `security.mfaRequiredForAdmins` (default **on** in production)
  - 10 single-use recovery codes, stored hashed
  - the secret is stored encrypted with AES-256-GCM using `MFA_ENCRYPTION_KEY` from the environment
- **Rate limits:** sign-in allows 10 attempts per minute per IP plus the per-account lockout. Reset allows
  3 requests per 15 minutes per account and 10 per IP. Submission allows 10 tickets per hour per user,
  configurable.
- **Alternatives considered:** email OTP was rejected because it depends on SMTP reliability. WebAuthn was
  rejected as the bigger build; it is a later option.

## R-07 CSRF protection (§II)

- **Decision:**
  - **Double-submit token:** a random token in a readable `csrf_token` cookie, which the client echoes in `X-CSRF-Token` on every state-changing request.
  - A global `CsrfGuard` compares the two in constant time.
  - It also verifies that `Origin` (or `Referer`) matches `APP_ORIGIN`.
  - Together with `SameSite=Strict`, this gives defence in depth.
- **Alternatives considered:** SameSite alone is not sufficient under §II. The `csrf-csrf` package was
  rejected because the guard is about 30 lines.

## R-08 Authorization: deny by default, plus a central ticket visibility predicate

- **Decision:**
  - A global `AuthGuard` runs together with a global `PolicyGuard` that **fails closed**. Every handler must carry exactly one of `@Public()` or `@RequirePermission(...)`.
  - A boot-time check, also run as a unit test, walks the Nest route map and **fails startup** if a route has neither (§II).
  - Permissions are a typed `Record<Role, readonly Permission[]>` map in `shared/`, so the UI can hide controls. The server stays authoritative.
  - Record-level visibility is **one** pair of functions in `tickets/domain/ticket-visibility.ts`: `ticketVisibilityWhere(actor)` for lists and `canSeeTicket(actor, ticket)` for a single ticket. They implement FR-069, and every ticket, attachment, dashboard and report read path reuses them, as FIIS does with `incidentScopeWhere()`.
  - An out-of-scope or invisible record raises `NotFoundException` (§II, FR-063).
- **Visibility rule (FR-069):** a user sees a ticket if **any** of these holds:
  - they are its requester
  - they are a member or Team Lead of its current team
  - they are a Triage Officer whose office subtree contains the ticket's office
  - they are a System Owner whose office owns the ticket's system
  - they are an Administrator, Management or Auditor whose office subtree contains the ticket's office

  Internal notes are filtered for requester-only access, *per message*: someone who is both requester and agent sees notes only on tickets they can see as staff.

## R-09 Office scope: materialised path

- **Decision:** `Office.path` holds the ancestor ids joined by `/`, for example `/1/7/23/112/`, with a
  `text_pattern_ops` btree index. "In scope" becomes `office.path LIKE :actorPath || '%'`. A subtree move
  rewrites the paths in one transaction, which is rare and audited. Tickets keep `officeId` (the
  requester's office at submission, FR-062 and the edge cases) and join to the current path, so **scope
  follows the current hierarchy** while the historical office stays recorded.
- **Rationale:**
  - one indexed predicate works at every level (NHQ, region, district, station)
  - it generalises FIIS's `regionId` shortcut, which only covers the region level
  - it is fast at 300k tickets
- **Alternatives considered:**
  - A recursive CTE per query was rejected as slower and awkward in Prisma.
  - The `ltree` extension was rejected because Prisma does not support it natively.
  - Denormalised `regionId`/`districtId` columns were rejected because they do not cover units or future levels.
- **Open item [OPEN, carried from analysis §2]:** whether regional ICT units handle their own region's
  tickets is answered by **data, not code**. Routing goes to the system's default team, and teams belong
  to offices. Either model works without code changes (NFR-004).

## R-10 Ticket reference numbers (FR-004)

- **Decision:** `TicketNumberCounter(year PK, lastValue)`. Inside the submission transaction,
  `INSERT … ON CONFLICT (year) DO UPDATE SET lastValue = lastValue + 1 RETURNING lastValue` yields
  `ISP-2026-000123`. The year is the Asia/Manila year at submission. Gaps after a rollback are not
  possible, because the counter is in the same transaction. This reuses the FIIS
  `generate-incident-number` pattern.
- **Alternatives considered:** a PostgreSQL sequence per year was rejected because it needs DDL each
  year and sequences do not roll back.

## R-11 Attachments and malware scanning **[PO, depends on hosting]**

- **Flow:**
  1. `POST /api/attachments` stages the file for its uploader, unattached, for 24 hours.
  2. The type is sniffed by content.
  3. The file is scanned.
  4. Submitting a ticket or a message references the staged ids.

  A failed upload therefore never breaks submission, and retrying needs no retyping (edge case).
  Staged files that are never used are purged by a job.
- **Allow-list (spec default, confirmable):**
  - PNG, JPEG, WebP, PDF (signature sniffing, as in FIIS)
  - DOCX, XLSX, PPTX: a ZIP signature **and** a `[Content_Types].xml` entry of the expected type; macro-enabled types are rejected
  - plain-text `.txt` and `.log`: valid UTF-8, no NUL bytes
  - up to 10 MB per file and 5 per message, from `settings`
- **Storage:** an `AttachmentStorage` interface. The P1 driver is the local filesystem under
  `UPLOAD_DIR`, outside the web root, with random 128-bit keys, as in FIIS. An S3-compatible driver can
  be added if the hosting decision calls for one.
- **Download:** an authorised endpoint only. It checks `canSeeTicket` and sends
  `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and `Cache-Control: private,
  no-store`. Every download is audited (FR-060).
- **Scanning:** a `MalwareScanner` interface with a **ClamAV (clamd INSTREAM)** driver, called
  synchronously at upload. An infected file is rejected; a scanner that is down marks the file
  `PENDING_SCAN`, and it cannot be downloaded until a retry passes. A `NoopScanner` is allowed only when
  `NODE_ENV !== 'production'`, and the app refuses to start in production without a configured scanner
  (§II: "required before production").
- **Decision needed:** ClamAV runs anywhere: the BFP data centre, a government cloud or a VPS (as a
  sidecar container or a system service). That makes it hosting-neutral. **Recommendation: ClamAV,
  whatever the hosting choice.**

## R-12 Notifications: transactional outbox (FR-040–FR-045, US-5)

- **Decision:**
  - The service that makes a change writes the **in-app `Notification` rows** and the **`EmailOutbox`** rows in the **same transaction** as the change.
  - Recipients come from one pure `resolveRecipients(event, ticket)` function that skips the actor (FR-042) and inactive accounts (edge case), and never includes the requester for internal notes (FR-041).
  - An outbox worker runs every 30 seconds plus a post-commit nudge. It claims rows with `SKIP LOCKED` and sends through nodemailer.
  - Failures back off exponentially (1, 5, 15, 60 minutes, then 6 hours), up to 24 hours.
  - A unique `(eventId, recipientId)` key prevents duplicates.
  - Rows whose ticket has since closed, or which are older than 72 hours, are **dropped as stale** with status `EXPIRED` (edge case: notification backlog).
- **Email content:** minimal content (FR-042): the reference number, the event type and a link. There is
  no description, no message body and no attachment.
- **Rationale:** this is stronger than the FIIS after-commit dispatcher, which can lose notifications if
  the process crashes. FR-043 is met because the business transaction never waits on SMTP.
- **Alternatives considered:** sending after commit, as in FIIS, was rejected because of that loss
  window. A message broker was rejected as new infrastructure.

## R-13 Concurrency (edge case: concurrent edits)

- **Decision:** `Ticket.version` is an integer. Every workflow mutation sends `expectedVersion`, and the
  repository runs `UPDATE … WHERE id = $1 AND version = $2`. Zero affected rows returns **409
  `TICKET_CHANGED`** with the current ticket state, and the UI shows "This ticket changed. Showing the
  latest". Requester replies and messages are appends and need no version check, except the automatic
  Pending → In Progress transition, which uses the same guarded update.

## R-14 Lifecycle and the transition matrix (FR-030, FR-031)

- **Decision:** a pure module `workflow/domain/transitions.ts` exports:
  - `TRANSITIONS`, an exhaustive typed table of `(from, to, action) → allowed actor relations`, where the relations are `assignee`, `teamLead`, `triage`, `requester` and `system`
  - `assertTransition(actorRelations, ticket, action)`, which **only** the workflow service calls

  Escalation, reassignment and reopening are *actions* that produce `TicketEvent` rows, not statuses
  (analysis §5, FR-032). The matrix is unit-tested exhaustively: every pair of statuses multiplied by
  every relation (§V).

## R-15 Search and lists (NFR-003)

- **Decision:**
  - An exact reference-number match short-circuits to the ticket.
  - Otherwise a PostgreSQL full-text search runs over a generated `searchVector` column built from `subject` and `description`, using the `simple` configuration (mixed English and Filipino text, so no stemming surprises). It has a GIN index, is added by a raw-SQL migration and is mapped as `Unsupported` in Prisma, and queries go through Prisma TypedSQL.
  - Lists use server-side offset pagination with 25 rows per page and a maximum of 100.
  - Composite indexes cover every preset filter: `(teamId, status, updatedAt)`, `(assigneeId, status)`, `(requesterId, createdAt)`, `(officeId, status)` and `(status, resolvedAt)` for auto-close.
- **Alternatives considered:**
  - Elasticsearch or Meilisearch was rejected as new infrastructure.
  - `pg_trgm` was rejected for now; it can be added if subject fuzzy matching is needed.
  - Keyset pagination was rejected; it is the upgrade path if deep paging becomes slow, marked `shortcut:`.

## R-16 Time handling (NFR-007, FR-070)

- **Decision:**
  - All timestamps are stored as `timestamptz` UTC.
  - Display uses `Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila' })` through one shared formatter.
  - Day periods (reopen window, auto-close after Resolved, auto-close after Pending) are exact durations of
    N × 24 hours from the triggering timestamp, so reopen and auto-close share one cut-off and need no
    timezone arithmetic (Manila has no DST).
  - The P2 office-hours calculator `businessDuration(start, end, calendar)` is a pure function in `shared/` (UTC+8 fixed, Monday to Friday 08:00–17:00, with holidays from the database). Its unit tests cover weekend and holiday boundaries.

## R-17 Audit trail (FR-060, US-7)

- **Decision:** reuse the FIIS `recordAudit(tx, entry)` writer, called **inside the same transaction**
  as the change, with `auditSnapshot` and `auditChanges` over an explicit allow-list of fields.
  - **Append-only:** the application role has only `INSERT, SELECT` on `AuditEntry`, enforced by a
    migration (`REVOKE UPDATE, DELETE`), and a database trigger raises on UPDATE or DELETE. No API
    exists to change entries.
  - **Sign-in failures** for unknown usernames are recorded with the attempted username **hashed**, so
    the log holds no personal data for non-users.
  - **Ticket history** (`TicketEvent`) is separate from the audit trail, as in FIIS. User-visible
    history comes from `TicketEvent`. Security and admin events go to `AuditEntry`. Workflow actions
    write to both.

## R-18 Redaction (FR-034, edge case: personal data in content) **[PO]**

- **Proposal:** Administrators, plus Team Leads for their team's tickets, can redact a message body, the
  description or an attachment.
  - The content is replaced by "[Redacted by support on <date>]", and an attachment's file is deleted
    from storage.
  - Every redaction writes a `TicketEvent` and an `AuditEntry` that record **that** a redaction happened
    and why. The removed content itself is never recorded.
  - Redaction is allowed on Closed and Rejected tickets (FR-034).
- **Needs PO confirmation:** the spec says "staff can redact" (edge case) and "administrative redaction"
  (FR-034). The recommendation is **Administrators plus Team Leads**, because Agents should escalate
  instead.

## R-19 Bulk import (FR-064)

- **Decision:** a two-step API.
  - `POST /admin/users/import/preview` parses the CSV (UTF-8, BOM tolerated, up to 5,000 rows per
    file), validates every row with the shared `ImportUserRow` Zod schema plus database checks
    (duplicate email, office code exists and is within the admin's scope), and returns row results. It
    writes nothing.
  - `POST /admin/users/import/commit` re-validates and creates the valid rows in batches of 500, each
    batch in its own transaction, with an audit entry per batch and a downloadable result CSV.
  - Initial credentials are delivered by **password-set links by email**, the same mechanism as reset,
    using a 72-hour token. If SMTP is not configured, the admin sets temporary passwords instead.
- **Note:** "credentials through the agreed channel" (US-6, scenario 1) is treated as the reset-link
  email. **[PO confirm]**

## R-20 Hosting **[PO, still open from spec Assumptions]**

| Option | Fit | Notes |
|---|---|---|
| **A. BFP NHQ data centre** | Data stays on BFP premises, which simplifies the DPA posture | Needs a public HTTPS ingress, TLS certificates and an SMTP relay on-site |
| B. Government cloud (GovCloud) | Managed infrastructure | Procurement lead time |
| C. VPS, the Running Card System model | Fastest | Data-residency and DPA review needed with the DPO |

The plan is **hosting-neutral**:
- one Node process
- PostgreSQL 16 or later
- clamd
- a filesystem or S3-compatible attachment store
- an SMTP relay
- a TLS-terminating reverse proxy (nginx or Caddy) in front

`quickstart.md` runs everything locally with Docker Compose for PostgreSQL, clamd and Mailpit. The
**recommendation is A**, if BFP ICT can provide public ingress, because tickets and screenshots may hold
personal data from other BFP systems. The decision is needed **before production**, not before P1
development.

## R-21 Testing strategy (§V)

| Layer | Tool | Scope |
|---|---|---|
| Unit | Vitest | Transitions matrix, visibility predicate (as plain functions over fixtures), recipient resolution, reference numbers, TOTP RFC vectors, file sniffing, business-hours calculator, permission map |
| Integration/API | Vitest + supertest against `isupport_test` (a dedicated database, reset per file with `TRUNCATE`) | **Every route:** allowed role, denied role, out-of-scope record returns 404. Plus a test that walks the route map and asserts each route has an auth declaration |
| Component | Vitest + Testing Library (jsdom) | Shared UI: StatusBadge and PriorityBadge mapping, FormField errors, the DataView loading, empty, error and success states |
| E2E | Playwright + axe | The §V critical flows, plus axe scans on sign-in, new ticket, ticket detail and work queue (SC-007) |
| Load | k6, run as a script outside the dependency tree **[ASSUMPTION]** | NFR-003: 500 virtual users, lists and detail pages under 2 s at p95, before go-live |

## R-22 Frontend architecture

- **Decision:** follow the FIIS layers: `service/` (axios) → `hooks/` (TanStack Query) → `features/` →
  `pages/`, using shadcn on `@base-ui/react`, as in FIIS. The changes are:
  - The approved design tokens in `docs/ux/design-system.md` become CSS variables in `src/styles/theme.css`, and FIIS's BFP-red primary is **not** used: the approved primary is navy-700.
  - One `ticketStatusMeta` and one `priorityMeta` map in `shared/` drive every badge (FR-083, §VI).
  - Forms use react-hook-form with the shared Zod schemas.
  - Routes are those in IA §1.
  - Requester routes are mobile-first (FR-081).
  - The axios client handles 401 `TOKEN_EXPIRED` refresh (FIIS pattern) and attaches `X-CSRF-Token`.
- **Rationale:** reusing the house structure means FIIS developers can work on iSUPPORT at once.

## Summary of PO decisions requested

| # | Decision | Recommendation (**accepted by PO 2026-11-25**) | Blocks |
|---|---|---|---|
| PO-1 | New dependencies (R-04) | Approve the list as written | Phase 1 setup |
| PO-2 | Malware scanner (R-11) | ClamAV regardless of hosting | Production go-live |
| PO-3 | Hosting location (R-20) | Option A, NHQ data centre with public ingress. **Revised by PO 2026-12-03:** a VPS first, then on-premises Windows Server 2019 at NHQ | Production go-live |
| PO-4 | Who may redact (R-18) | Administrators + Team Leads (own team) | US-3/US-6 redaction tasks |
| PO-5 | Initial-credential channel (R-19) | Password-set link by email; admin temporary password as fallback | US-6 |
| PO-6 | Attachment allow-list and limits (R-11) | As listed: 10 MB per file, 5 per message, no macro-enabled Office files | US-1 (configurable, so not blocking) |
