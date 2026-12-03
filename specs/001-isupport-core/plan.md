# Implementation Plan: BFP iSUPPORT Core Platform

**Branch**: `001-isupport-core` | **Date**: 2026-11-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-isupport-core/spec.md` (approved by the PO 2026-11-23)
and the UI/UX package in [docs/ux/](../../docs/ux/README.md) (approved by the PO 2026-11-25).

**Status**: Approved by PO 2026-11-25, with decisions PO-1 to PO-6 accepted as recommended in
[research.md](research.md#summary-of-po-decisions-requested).

## Summary

iSUPPORT is BFP's central ticketing system for concerns about its information systems.
- BFP personnel submit tickets with attachments and get an `ISP-YYYY-NNNNNN` reference.
- Tickets auto-route to the affected system's default team.
- Triage Officers correct and assign them.
- Agents work them through an approved seven-status lifecycle with public replies and internal notes.
- Requesters confirm or reopen resolved tickets.
- In-app and email notifications, an append-only audit trail and role dashboards complete the MVP (P1).
- SLA, reports and request decisions follow in P2; satisfaction ratings and a knowledge base in P3.

**Technical approach:**
- The BFP house stack (FIIS) as a **modular monolith**: NestJS 12, Prisma 7 and PostgreSQL behind a React
  19 SPA, served from one Node 24 process.
- A new `@isupport/shared` workspace carries the Zod schemas, permission maps and the status/priority
  catalogue shared by client and server.
- The FIIS patterns are kept: cookie JWT with rotation, `recordAudit(tx)`, the counter-table reference
  numbers, signature-sniffed attachments and the scope predicate. They are hardened for internet
  exposure with CSRF tokens, helmet, rate limits, admin TOTP, ClamAV and refresh-token reuse detection.
- A transactional outbox carries notifications.

## Technical Context

**Language/Version**: TypeScript 6.0.3 (`strict`) on Node.js 24 LTS; ESM throughout. Versions are pinned
exactly ([research R-03](research.md#r-03-versions-pinned-exactly-vii)).

**Primary Dependencies**:
- **Backend:** NestJS 12.0.3, Prisma 7.10.0 with `@prisma/adapter-pg`, Zod 4.6.5
  (`StandardSchemaValidationPipe`), bcrypt 6.0.0, `@nestjs/jwt`, `@nestjs/schedule`, `@nestjs/throttler`,
  helmet, nodemailer and csv-parse.
- **Frontend:** React 19.3, Vite 8.3, Tailwind 4.3, shadcn/ui on `@base-ui/react`, TanStack Query 5,
  React Router 8, react-hook-form, axios and recharts.
- The new packages await **PO-1** ([R-04](research.md#r-04-new-dependencies-po-significant-ones-need-approval-vii)).

**Storage**:
- PostgreSQL 16+ for all records and a transactional email outbox.
- Attachments go on the filesystem (`UPLOAD_DIR`, outside the web root, random keys) behind an
  `AttachmentStorage` interface, so an S3-compatible driver can be swapped in after **PO-3**.

**Testing**:
- Vitest for unit tests and for API tests (supertest against the dedicated `isupport_test` database).
- Vitest with Testing Library for shared UI components.
- Playwright with axe-core for E2E and accessibility.
- k6 for the NFR-003 load check.

**Target Platform**: a Linux server behind a TLS reverse proxy, internet-facing over HTTPS (NFR-002).
Browsers are evergreen Chromium, Firefox and Safari, desktop and mobile. The design is hosting-neutral.
**PO-3** (2026-12-03): a VPS first, then on-premises Windows Server 2019, so T146 covers Windows too.

**Project Type**: a web application (SPA plus REST API) deployed as one process. It is a modular monolith
in npm workspaces: `backend/`, `frontend/`, `shared/` and `e2e/`.

**Performance Goals**: at 500 concurrent users with 35,000 accounts and 5,000 tickets a month:
- ticket lists and detail pages within 2 s at p95
- 12-month standard reports (P2) within 10 s
- all of this with 5 years of data, about 300,000 tickets (NFR-003, NFR-004)

**Constraints**:
- Data Privacy Act (RA 10173); PIA and DPO review before go-live.
- WCAG 2.2 AA.
- Requester flows fully usable on a 390 px mobile screen.
- Out-of-scope records return 404.
- Audit written in the same transaction.
- Notification failure never blocks an action.
- Times stored in UTC and shown in Asia/Manila.
- No string-built SQL. The full-text search uses Prisma TypedSQL with parameters.

**Scale/Scope**:
- 13 user stories (8 in P1, 3 in P2, 2 in P3).
- About 17 screens (IA §5).
- About 9 backend modules and about 80 endpoints ([contracts/rest-api.md](contracts/rest-api.md)).

All "NEEDS CLARIFICATION" items are resolved in [research.md](research.md). Items that remain are **PO
decisions with a recommended default**. None blocks P1 development; PO-2 and PO-3 block production.

## Constitution Check

*GATE: must pass before Phase 0 research. Re-checked after Phase 1 design (below).*

| Principle | How this plan complies | Status |
|---|---|---|
| **I. Spec-first & traceability** | Every endpoint and entity cites its FR or US (contracts, data-model). Validation scenarios V1–V16 map to the spec's independent tests. Unknowns are recorded as `[PO]` or `[ASSUMPTION]`, not invented (R-18 and R-19 are raised for confirmation) | ✅ |
| **II. Security & privacy (NON-NEGOTIABLE)** | Deny by default, with a boot-time route-auth check (R-08). One visibility predicate gives 404 when out of scope. bcrypt, lockout, rotating refresh with reuse detection, forced initial change (R-05). CSRF double-submit plus origin check (R-07). Zod on every input, Prisma or parameterised TypedSQL only. Text rendered as text. helmet and CSP. Attachments sniffed, scanned, stored outside the web root, downloaded only through an endpoint and audited (R-11). Append-only audit in the same transaction, with a DB trigger and REVOKE (R-17). Minimal email content. Env validated, secrets never logged. PIA and DPO listed as a go-live gate | ✅ (PO-2 and PO-3 must close before production) |
| **III. Modular monolith & layers** | One deployable. Modules: identity, organization, catalog, attachments, tickets, workflow, notifications, dashboards, audit, settings (plus reporting, sla and kb later). Controller → service → repository, as in FIIS. Transitions, visibility and recipients are pure domain modules. Side effects go through the outbox and SKIP LOCKED jobs after commit | ✅ |
| **IV. Strict typing & validation** | TS strict. Zod only, with `.strict()` schemas in `@isupport/shared` used by both client and server (R-01). Explicit field lists on writes. One error envelope with stable codes ([contracts/conventions.md](contracts/conventions.md)) | ✅ (fixes the FIIS gap of no shared schemas) |
| **V. Test discipline** | Unit tests for the matrix, SLA math, reference numbers and permission maps. API tests per route for allowed, denied and 404 cases against `_test` only. Playwright for the five named critical flows. Regression-test rule kept. Gate command in quickstart §3 | ✅ |
| **VI. UX consistency & accessibility** | The approved UX package is the input. Tokens come from `docs/ux/design-system.md` as CSS variables. A single `ticketStatusMeta` and `priorityMeta` in shared. A DataView component enforces loading, empty, error and success states. Confirmation dialogs for destructive actions. axe in E2E. Mobile-first requester routes. Screens not yet drawn (sign-in, notification centre, the other dashboards, admin tree, reports, KB) are drawn and approved **before** their frontend tasks (README "Not yet designed") | ✅ (gate carried into tasks) |
| **VII. Simplicity & dependencies** | No Redis, broker, search engine or OTP, timezone or file-type libraries. Ten new packages, each with a written reason, pending PO-1. Versions are exact and lockfiles committed. Shortcuts are marked (offset pagination, single-instance throttler storage, audit partitioning) | ✅ (pending PO-1) |
| **VIII. Living documentation** | ADRs to write in the first implementation tasks: ADR-001 workspace layout, ADR-002 outbox and in-process jobs, ADR-003 materialised office path, ADR-004 ClamAV, ADR-005 hosting (after PO-3). `docs/ARCHITECTURE.md` and `docs/DATA_MODEL.md` follow the FIIS format, and every doc marks what is planned and what is implemented | ✅ |

**Deviations from FIIS (not constitution violations; recorded as ADR-001):**
- A root npm workspace with a `shared/` package. FIIS has two independent projects.
- The primary colour is navy-700 (approved design system), not FIIS's BFP red.
- Frontend component tests exist; FIIS has none.

**Re-check after Phase 1 design:** ✅ **PASS.**
- The data model has no hard deletes for referenced entities.
- Each list path has an index.
- Each contract route declares its auth.
- The authorization matrix defines the three test cases per route.
- No gate violation was found, so Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-isupport-core/
├── spec.md               # Approved specification
├── plan.md               # This file
├── research.md           # Phase 0: decisions R-01…R-22, PO decisions PO-1…PO-6
├── data-model.md         # Phase 1: entities, lifecycle, indexes
├── quickstart.md         # Phase 1: setup, quality gate, validation scenarios V1–V16
├── contracts/
│   ├── conventions.md            # Envelope, error codes, CSRF, pagination, projections
│   ├── rest-api.md               # Endpoint catalogue (P1 detailed, P2/P3 outlined)
│   ├── authorization-matrix.md   # Role → permission, visibility, action × relation
│   └── notification-events.md    # Events → recipients, email allow-list
├── checklists/           # Existing spec checklist; /speckit-checklist adds more
└── tasks.md              # Phase 2 (/speckit-tasks), NOT created by this command
```

### Source Code (repository root)

```text
package.json                 # npm workspaces: backend, frontend, shared, e2e; root scripts only
.env.example                 # placeholders only
docker/compose.dev.yml       # postgres:16, clamav, mailpit (dev/test only)
docs/adr/                    # ADR-001…005
docs/ARCHITECTURE.md, docs/DATA_MODEL.md

shared/                      # @isupport/shared (no runtime deps besides zod)
└── src/
    ├── schemas/             # tickets, messages, auth, admin, settings, import, list queries
    ├── auth/permissions.ts  # Role → Permission map (R-08)
    ├── ticket/status-meta.ts, priority-meta.ts   # single badge mapping (FR-083)
    ├── errors.ts            # error codes (contracts/conventions.md)
    └── time/                # Manila formatting; business-hours calculator (P2)

backend/
├── prisma/schema.prisma, prisma/models/*.prisma, prisma/migrations/, prisma/seed.ts
└── src/
    ├── main.ts, app.module.ts           # helmet, cookies, CSRF, global guards, static SPA
    ├── config/env.ts                    # Zod-validated env; production fail-fast rules
    ├── common/                          # guards (Auth, Policy, Csrf), decorators, error filter, route-auth check
    └── modules/
        ├── identity/      # auth, sessions, MFA, password tokens, IdentityProvider port
        ├── organization/  # offices (path), units, users, roles, bulk import
        ├── catalog/       # systems, categories, teams
        ├── settings/
        ├── attachments/   # storage port, file sniffing, MalwareScanner port (clamd)
        ├── tickets/       # create, reference numbers, lists/search, detail projections, visibility
        ├── workflow/      # domain/transitions.ts, actions, links, bulk, redaction, scheduled auto-close
        ├── notifications/ # resolve-recipients, in-app, email outbox worker, templates
        ├── dashboards/
        └── audit/         # recordAudit(tx), viewer
    # Each module: *.controller.ts → *.service.ts → *.repository.ts, domain/*.ts (pure), *.spec.ts
backend/test/api/            # supertest suites per module (allowed/denied/404)

frontend/
└── src/
    ├── styles/theme.css     # design tokens from docs/ux/design-system.md
    ├── components/ui/       # shadcn primitives
    ├── components/common/   # PageHeader, DataView (4 states), StatusBadge, PriorityBadge, FormField,
    │                        # FileUpload, ConfirmDialog, EmptyState, ErrorSummary, Timeline, Composer
    ├── components/layout/   # AppShell, Sidebar, TopBar, MobileTabBar
    ├── service/             # axios client (refresh + CSRF), per-module services
    ├── hooks/               # TanStack Query hooks per module
    ├── features/            # tickets, triage, queue, notifications, admin, audit, dashboards, auth
    └── pages/, router.tsx   # routes per IA §1

e2e/
├── tests/                   # critical flows (constitution §V) + @a11y scans
└── fixtures/
```

**Structure Decision**:
- It is a web application with the FIIS backend/frontend split, plus a `shared/` workspace required by
  constitution §IV and an `e2e/` workspace for Playwright.
- NestJS modules map one-to-one to the approved system modules (analysis §3).
- Production is one artifact: `backend/dist` serving `frontend/dist`.

## Delivery Phasing (input to `/speckit-tasks`)

| Phase | Content | Exit |
|---|---|---|
| **0. Foundation** | Workspaces, env, Prisma setup, error envelope, guards (Auth, Policy, CSRF), route-auth check, audit writer, helmet, throttler, design tokens, AppShell, DataView, badges, ADR-001…004 | The gate command is green on an empty app |
| **1. Org & identity (US-6 backend first)** | Offices (path), units, users, roles, teams, systems, categories, settings, seed; sign-in, refresh, lockout, forced change, reset, admin MFA | V10 and V12 pass (admin UI after the S01, S10–S13 designs are approved) |
| **2. Intake (US-1)** | Attachments (sniffing and ClamAV), reference numbers, routing, create, My tickets, requester detail | V1–V3 |
| **3. Triage & work (US-2, US-3, US-4)** | Transitions matrix, actions, concurrency, links and bulk, redaction (after PO-4), staff detail, TicketList presets, scheduler auto-close and reminders | V4–V8 |
| **4. Notifications (US-5)** | Recipients, in-app centre and bell, outbox worker | V9 |
| **5. Audit viewer & dashboards (US-7, US-8)** | Audit UI; 5 dashboards using the list query builder | V13, V14 |
| **6. Hardening & release P1** | axe audit, load test, security review and VAPT, PIA and DPO, hosting runbook (PO-3) | V15, V16; NFR-002 review |
| P2 / P3 | SLA (US-9), reports (US-10), decisions (US-11) / feedback (US-12), KB (US-13) | Planned in detail when started |

## Risks

| Risk | Mitigation |
|---|---|
| Hosting not decided (PO-3) delays go-live | Hosting-neutral design; decision needed only before Phase 6 |
| SMTP relay late | In-app notifications plus admin password reset keep the system usable (spec Assumptions); Mailpit in dev |
| Bulk import of 35k accounts floods email | Outbox throttles the send rate (configurable messages per minute) |
| Undrawn screens delay frontend tasks | Draw them per feature before coding (constitution §VI); the backend proceeds in parallel |
| Audit table growth | Indexes plus a required date range; yearly partitioning documented as the upgrade path |

## Complexity Tracking

No constitution violations to justify.
