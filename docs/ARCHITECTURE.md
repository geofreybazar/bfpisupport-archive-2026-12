# iSUPPORT architecture

|             |                                                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Status**  | P1 (US1–US8) **implemented**. P2/P3 (SLA, reports, decisions, ratings, knowledge base) **planned**, marked _(planned)_ below                                               |
| **Updated** | 2026-12-03                                                                                                                                                                 |
| **Sources** | [plan.md](../specs/001-isupport-core/plan.md) · [research.md](../specs/001-isupport-core/research.md) · [contracts/](../specs/001-isupport-core/contracts/) · [ADRs](adr/) |

This page is the map for a developer joining the project: what runs, where the code for each concern
lives, and the rules that every change must keep. The specs say _why_; this page says _where_.

## 1. Shape

One Node.js process serves both the REST API (`/api/v1/…`) and the built React SPA. PostgreSQL holds
every record, including the email outbox and job locks. Attachments are files in `UPLOAD_DIR`.

```text
browser ──HTTPS──▶ reverse proxy (TLS) ──▶ node backend/dist/main.js ──▶ PostgreSQL 16+
                                             │  API /api/v1 + SPA       ├─▶ UPLOAD_DIR (files)
                                             │  in-process jobs         ├─▶ clamd (malware scan)
                                             └──────────────────────────└─▶ SMTP relay (outbox)
```

- **Stack:** TypeScript (strict, ESM) on Node 24. Backend NestJS 12 + Prisma 7 (`adapter-pg`) + Zod.
  Frontend React 19 + Vite + Tailwind + shadcn/ui + TanStack Query. Versions are pinned exactly.
- **Workspaces** ([ADR-001](adr/ADR-001-workspace-layout.md)): `shared/` (Zod schemas, permission map,
  status/priority metadata, error codes, Manila time), `backend/`, `frontend/`, `e2e/` (Playwright).
  The API and the SPA validate with the same schemas from `shared/`.
- **Hosting** (PO-3, decided 2026-12-03): a VPS first, then the NHQ on-premises Windows Server 2019.
  The runbook for both: [docs/ops/runbook.md](ops/runbook.md).

## 2. Backend modules

`backend/src/modules/<name>/`: controller → service → repository, with pure rules in `domain/`.

| Module                               | Owns                                                                                                                                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `identity`                           | Sign-in, 15-minute access JWT + rotating refresh token (7-day family, reuse detection), lockout, password set/reset tokens, admin TOTP MFA                          |
| `organization`                       | Office tree (materialised `path`, [ADR-003](adr/ADR-003-materialised-office-path.md)), units, users, roles, CSV bulk import                                         |
| `catalog`                            | Information systems, categories, support teams and members                                                                                                          |
| `settings`                           | Admin-editable settings (`Setting` key/value, defaults and schemas in `shared/src/settings.ts`)                                                                     |
| `attachments`                        | Upload staging, type sniffing, size limits, `MalwareScanner` port (clamd, [ADR-004](adr/ADR-004-clamav-malware-scanning.md)), `AttachmentStorage` port (filesystem) |
| `tickets`                            | Create, reference numbers `ISP-<year>-NNNNNN`, routing, lists/presets/search, detail projections, the visibility rule                                               |
| `workflow`                           | Status transitions table, staff actions, optimistic concurrency (`version`), links, bulk, redaction, auto-close job                                                 |
| `notifications`                      | Recipient rules, in-app notifications, transactional email outbox and its worker                                                                                    |
| `dashboards`                         | Per-role dashboards; every figure links to a list with the same total                                                                                               |
| `audit`                              | `recordAudit(tx)` and the read-only audit viewer                                                                                                                    |
| `jobs`                               | In-process scheduler with Postgres advisory locks ([ADR-002](adr/ADR-002-outbox-and-in-process-jobs.md))                                                            |
| `sla`, `reporting`, `feedback`, `kb` | _(planned, P2/P3)_                                                                                                                                                  |

## 3. Request pipeline and security rules

Every request passes, in order: helmet headers (CSP `script-src 'self'`, HSTS, no framing) →
request ID → **ThrottlerGuard** (300/min per IP) → **CsrfGuard** (double-submit token plus `Origin`
check on writes) → **AuthGuard** (access cookie, 401) → **PolicyGuard** (route permissions from
`shared/src/auth/permissions.ts`, 403) → Zod validation → controller. Errors leave through one filter
as the envelope in [contracts/conventions.md](../specs/001-isupport-core/contracts/conventions.md).

Rules every change keeps:

- **Deny by default.** Every route declares `@Public`, `@Authenticated` or `@RequirePermission`; the
  app refuses to boot otherwise, and `test/api/security/route-coverage.api.spec.ts` checks each one.
- **Out of scope is 404, never 403.** Ticket access goes through `ticketVisibility(actor)` (Prisma) or
  its SQL mirror `ticketVisibilitySql(actor)` in `tickets/domain/ticket-visibility.ts`. Change both
  together.
- **Audit in the same transaction** as the change it records. `AuditEntry` and `TicketEvent` are
  append-only (database triggers reject `UPDATE` and `DELETE`).
- **Notifications never block an action.** Writes add `Notification`/`EmailOutbox` rows in the same
  transaction; the worker sends mail later, at most once per dedupe key.
- **No string-built SQL.** Raw SQL uses Prisma's tagged templates with parameters.
- **Times are UTC in the database and Asia/Manila on screen** (`shared/src/time`).
- **Internal notes and staff-only events never reach requesters:** the requester projections leave
  them out at the query, not in the UI.

## 4. Background jobs

Jobs run inside the app process every interval; a Postgres advisory lock makes sure only one process
runs each job at a time. `npm run jobs:run -- <name>` runs one by hand. `JOBS_DISABLED=1` turns them off.

| Job                | Every           | Does                                                                                         |
| ------------------ | --------------- | -------------------------------------------------------------------------------------------- |
| `email-outbox`     | 30 s            | Sends pending emails; retries after 1, 5, 15, 60 min, then every 6 h, for up to 24 h         |
| `auto-close`       | 15 min          | Reminds requesters of tickets waiting on them, then closes those and unconfirmed resolutions |
| SLA at-risk/breach | _(planned, P2)_ |                                                                                              |

Known gap: staged uploads that are never attached to a ticket expire after 24 hours but their files stay
in `UPLOAD_DIR`. A cleanup job is not yet written.

## 5. Frontend

`frontend/src/`: `features/<area>/` (pages and their parts), `components/common` (DataView with its
four states, badges, ErrorSummary, Timeline, Composer), `components/layout` (AppShell), `service/`
(axios client: refresh on 401 `TOKEN_EXPIRED`, `X-CSRF-Token` on writes), `router.tsx` (routes per
[information-architecture.md](ux/information-architecture.md)). Design tokens from
[design-system.md](ux/design-system.md). Requester pages are mobile-first (390 px).

## 6. Tests

| Layer      | Where                                 | Runs against                                           |
| ---------- | ------------------------------------- | ------------------------------------------------------ |
| Unit       | `*/src/**/*.spec.ts`                  | Pure code                                              |
| API        | `backend/test/api/`                   | The real app and the `isupport_test` database only     |
| E2E + a11y | `e2e/tests/`                          | The built app, Chromium desktop and 390 px mobile, axe |
| Load       | `perf/` ([README](../perf/README.md)) | A `*_perf` database with 300k tickets, k6              |

The gate before any merge: `npm run lint && npm run typecheck && npm test && npm run test:api && npm run test:e2e && npm run build`.

## 7. Configuration

Environment variables are validated at boot by `backend/src/config/env.ts`; see `.env.example`. In
production the app refuses to start without a malware scanner, without `Secure` cookies, or with a test
database. The database pool is 30 connections per process, with parallel query off
(`backend/src/prisma/prisma.service.ts`, tuned in T142). The throttler keeps its counts in memory, so
it is per process: running several processes needs a shared store.
