---
description: "Task list for BFP iSUPPORT Core Platform (001-isupport-core)"
---

# Tasks: BFP iSUPPORT Core Platform

**Input**: Design documents from `specs/001-isupport-core/`: [plan.md](plan.md), [spec.md](spec.md),
[research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/),
[quickstart.md](quickstart.md), plus [docs/ux/](../../docs/ux/README.md) and the
[constitution](../../.specify/memory/constitution.md).

**Tests**: tests are **required**. Constitution §V is non-negotiable for authorization:
- unit tests for domain rules
- API tests for **every route**, covering an allowed role, a denied role and an out-of-scope record (404)
- Playwright for the critical flows

Write test tasks first, and make sure they fail before you implement.

**Organisation**: the phases follow the delivery phasing in plan.md: Foundation → Org & identity (US6)
→ Intake (US1) → Triage & work (US2–US4) → Notifications (US5) → Audit & dashboards (US7, US8) →
P1 hardening → P2 (US9–US11) → P3 (US12, US13). Story labels use the spec's numbering.

**Constitution §VI gate**: a `🎨 DESIGN GATE` task covers each screen that is not yet in the approved
UX package. It adds wireframes to `docs/ux/wireframes.md`, and, where useful, artboards to the prototype.
It **requires PO approval**, recorded in `docs/ux/README.md` "Decisions for the PO", before the frontend
tasks that depend on it. The backend tasks of the same story do not wait for it.

**Already approved designs** (no gate): S03 New ticket and confirmation, S04/S02 requester dashboard and
My tickets, S05 requester ticket detail, S06 staff ticket detail, S07 ticket lists, S10 users and bulk
import, S17 system states, and the design system.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on incomplete tasks)
- **[Story]**: US1…US13 from spec.md. Setup, Foundational and Polish tasks have no label
- Requirement traces are in parentheses, for example *(FR-004)*
- `DM:Entity.field` cites the canonical field constraints in [data-model.md](data-model.md)

## Path Conventions

The project uses npm workspaces (plan.md § Project Structure): `shared/src/`, `backend/src/modules/<module>/`,
`backend/prisma/`, `backend/test/api/`, `frontend/src/` and `e2e/tests/`. Backend modules follow
`*.controller.ts` → `*.service.ts` → `*.repository.ts`, with pure rules in `domain/*.ts` and unit specs
beside the files they test (`*.spec.ts`). Relative imports use `.js` suffixes (ESM).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: create the workspace, tooling and local infrastructure *(constitution: Technology Baseline; research R-01, R-03)*

- [X] T001 Create the root `package.json` with npm workspaces `backend`, `frontend`, `shared` and `e2e`; root scripts `dev`, `build`, `lint`, `typecheck`, `test`, `test:api`, `test:e2e`, `db:migrate`, `db:seed` and `jobs:run`; `.nvmrc` (24); and `.gitignore` (node_modules, dist, .env, uploads, coverage, playwright-report) at the repository root *(R-01)*
- [X] T002 Scaffold the NestJS 12 ESM backend in `backend/` (`package.json` with `"type": "module"` and exact versions from research R-03; `nest-cli.json`; `tsconfig.json` with `strict`; `tsconfig.build.json`; `vitest.config.ts`; `vitest.config.api.ts`), modelled on the FIIS backend *(R-03)*
- [X] T003 [P] Scaffold the React 19 + Vite 8 frontend in `frontend/` (`package.json` with the exact R-03 versions; `vite.config.ts` proxying `/api` to :3000 with the `@/` alias; strict `tsconfig.json`; `vitest.config.ts` with jsdom; `index.html`) *(R-03, R-22)*
- [X] T004 [P] Scaffold the `@isupport/shared` package in `shared/` (`package.json` with zod 4.6.5 as its only dependency, `tsconfig.json` emitting ESM and declarations, `src/index.ts`) *(R-01, constitution §IV)*
- [X] T005 [P] Scaffold the Playwright workspace in `e2e/` (`package.json` with `@playwright/test` 1.65.1 and `@axe-core/playwright` 4.14.1, `playwright.config.ts` with a chromium project, a 390 px mobile project and a webServer pointing at the built app) *(R-21)*
- [X] T006 [P] Configure linting and formatting: `backend/.oxlintrc.json`, `frontend/eslint.config.js`, a root `.prettierrc` (single quotes, trailing commas, as in FIIS) and `.editorconfig`, and enforce Conventional Commits in the `CONTRIBUTING.md` notes *(constitution: Conventions)*
- [X] T007 [P] Create `docker/compose.dev.yml` with postgres:16 (databases `isupport_dev` and `isupport_test`), clamav/clamav (clamd on 3310) and axllent/mailpit (SMTP 1025, UI 8025), for development and test only *(quickstart §2, R-11, R-20)*
- [X] T008 [P] Create `.env.example` with placeholder values for every variable in quickstart §2, and no real secrets *(constitution §II)*
- [X] T009 [P] Add the CI workflow `.github/workflows/ci.yml`: install, lint, typecheck, unit, API tests (postgres service), build, and e2e (postgres, clamav and mailpit services) *(constitution: Quality Gates)*
- [X] T010 [P] Write ADRs `docs/adr/ADR-001-workspace-layout.md`, `ADR-002-outbox-and-in-process-jobs.md`, `ADR-003-materialised-office-path.md` and `ADR-004-clamav-malware-scanning.md`, based on research R-01, R-02/R-12, R-09 and R-11 *(constitution §VIII)*

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the security spine, shared contracts, the base schema and the design-system components that every story uses.

**⚠️ CRITICAL**: no user story work can begin until this phase is complete.

### Shared contracts

- [X] T011 [P] Define the enums `Role`, `OfficeLevel`, `UserStatus`, `TicketStatus`, `Priority`, `HandlingType`, `MessageKind`, `RejectionReason`, `TicketEventType` and `NotificationType` in `shared/src/enums.ts`, mirroring data-model §1–4 *(FR-002, FR-021, FR-030, FR-061)*
- [X] T012 [P] Define the error codes and the error envelope type from contracts/conventions.md in `shared/src/errors.ts` *(constitution §IV)*
- [X] T013 [P] Define the `Permission` union and the `ROLE_PERMISSIONS: Record<Role, readonly Permission[]>` map from contracts/authorization-matrix.md §1 in `shared/src/auth/permissions.ts`, with a unit test asserting that the map is exhaustive in `shared/src/auth/permissions.spec.ts` *(FR-061, R-08)*
- [X] T014 [P] Create the single status and priority badge mapping (label, requester label, tone token, lucide icon) from design-system §6.1–6.2 in `shared/src/ticket/status-meta.ts` and `shared/src/ticket/priority-meta.ts` *(FR-083)*
- [X] T015 [P] Create the shared pagination and list query schemas (`page`, `pageSize` capped at 100, an allow-listed `sort`) and `Page<T>` in `shared/src/schemas/list.ts` *(NFR-003, conventions § Lists)*
- [X] T016 [P] Create the Manila time helpers (`formatManila`, `manilaYear`, `addDays` with exact 24-hour days per R-16) in `shared/src/time/manila.ts`, with unit tests for the UTC+8 day and year boundaries in `shared/src/time/manila.spec.ts` *(NFR-007, R-16)*

### Backend platform

- [X] T017 Implement a Zod-validated environment in `backend/src/config/env.ts` that fails fast in production when the scanner is missing, `Secure` cookies are off, or `DATABASE_URL` points at a `_test` database *(constitution §II, quickstart §2)*
- [X] T018 Set up Prisma 7 with `@prisma/adapter-pg`: `backend/prisma.config.ts`, `backend/prisma/schema.prisma` (generator output `src/generated/prisma`), `backend/src/prisma/prisma.service.ts` and `backend/src/prisma/prisma.module.ts`, following the FIIS pattern *(R-03)*
- [X] T019 Create the base schema models `Office`, `Unit`, `User`, `Credential`, `UserRole`, `RefreshToken`, `Setting` and `AuditEntry` in `backend/prisma/models/organization.prisma`, `identity.prisma`, `settings.prisma` and `audit.prisma`, per DM:Office.code, DM:Office.name, DM:Office.level, DM:Office.parentId, DM:Office.path, DM:Unit.name, DM:User.email (citext unique), DM:User.status, DM:UserRole and DM:AuditEntry, with the index on `Office.path text_pattern_ops` *(FR-060–FR-066)*
- [X] T020 Write the migration `backend/prisma/migrations/0001_base/` together with a raw SQL step that enables `citext`, creates the `path` pattern index, `REVOKE UPDATE, DELETE ON "AuditEntry"`, and a trigger that raises on UPDATE or DELETE of `AuditEntry` *(FR-060, R-17)*
- [X] T021 [P] Implement the global error filter that maps Zod, Prisma (P2002 → `CONFLICT`, P2025 → `NOT_FOUND`) and Nest exceptions into the envelope with a `requestId`, never leaking stack traces, in `backend/src/common/filters/api-exception.filter.ts`, and a request-id middleware in `backend/src/common/middleware/request-id.middleware.ts` *(constitution §II, §IV)*
- [X] T022 [P] Implement the structured logger with PII and secret redaction (email, password, token, cookie and authorization keys) in `backend/src/common/logging/logger.ts`, with a unit test proving redaction in `logger.spec.ts` *(constitution §II)*
- [X] T023 Implement `main.ts` and `app.module.ts`: the `/api/v1` prefix, helmet with a strict CSP and HSTS, cookie-parser, `StandardSchemaValidationPipe`, the global `ThrottlerGuard`, and ServeStatic of `frontend/dist` only when it exists, in `backend/src/main.ts` and `backend/src/app.module.ts` *(NFR-002, R-02, R-04)*
- [X] T024 Implement the decorators `@Public()`, `@RequirePermission(...)`, `@AllowPendingPasswordChange()` and `@CurrentUser()` in `backend/src/common/decorators/` *(R-08)*
- [X] T025 Implement the global `AuthGuard` (access-cookie JWT → `Actor {userId, officeId, officePath, roles, permissions, teamIds, mustChangePassword}`; `TOKEN_EXPIRED` and `PASSWORD_CHANGE_REQUIRED` behave as in FIIS) in `backend/src/common/guards/auth.guard.ts` *(FR-061, FR-065)*
- [X] T026 Implement the global fail-closed `PolicyGuard`, which denies any handler without `@Public` or `@RequirePermission`, in `backend/src/common/guards/policy.guard.ts` *(constitution §II, R-08)*
- [X] T027 Implement the global `CsrfGuard` (double-submit `csrf_token` cookie compared with the `X-CSRF-Token` header in constant time, plus an `Origin`/`Referer` check against `APP_ORIGIN`, on POST, PUT, PATCH and DELETE) in `backend/src/common/guards/csrf.guard.ts` *(R-07)*
- [X] T028 Implement the boot-time route-auth coverage check: walk the Nest `DiscoveryService` routes and throw at startup if any route lacks an auth declaration, in `backend/src/common/security/route-auth-check.ts`, with a unit test in `route-auth-check.spec.ts` *(constitution §II)*
- [X] T029 [P] Implement `recordAudit(tx, entry)`, `auditSnapshot` and `auditChanges` with per-target field allow-lists (port FIIS `audit.writer.ts`) in `backend/src/modules/audit/audit.writer.ts`, with unit tests confirming that sensitive fields are never recorded in `audit.writer.spec.ts` *(FR-060, R-17)*
- [X] T030 [P] Implement the office-scope helper `officeScopeWhere(actor)` and `isInScope(actor, officePath)` with the materialised-path prefix rule in `backend/src/modules/organization/domain/office-scope.ts`, with unit tests in `office-scope.spec.ts` *(FR-052, FR-063, R-09)*
- [X] T031 [P] Implement the settings service with per-key Zod schemas and defaults from DM:Setting.key in `shared/src/settings.ts` and `backend/src/modules/settings/settings.service.ts` and `settings.repository.ts`, with in-process caching invalidated on write *(FR-035, FR-021)*
- [X] T032 Implement the `IdentityProvider` port and `LocalIdentityProvider`: bcrypt cost 12, verification, lockout counters per DM:Credential.failedAttempts and DM:Credential.lockedUntil, using `security.lockoutThreshold` and `security.lockoutMinutes`, in `backend/src/modules/identity/identity-provider.ts` and `local-identity.provider.ts` *(FR-065, FR-068, R-05)*
- [X] T033 Implement the session service: issue a 15-minute access JWT, a 7-day refresh token in a family stored hashed per DM:RefreshToken.tokenHash, rotate it, revoke the family on reuse, set the cookies with the attributes in contracts/conventions.md, plus the CSRF cookie, in `backend/src/modules/identity/session.service.ts` and `session.repository.ts` *(R-05, R-07)*
- [X] T034 Implement `POST /auth/sign-in`, `/auth/refresh`, `/auth/sign-out`, `GET /auth/me` and `POST /auth/change-password` (which revokes other sessions and enforces the FR-065 password policy via a shared `passwordPolicy` schema in `shared/src/schemas/auth.ts` with a bundled common-password list), with per-IP throttling and audit entries for success, failure and lockout (failures for unknown users store a hashed email), in `backend/src/modules/identity/auth.controller.ts` and `auth.service.ts` *(FR-060, FR-065, R-17)*
- [X] T035 [P] API tests for the auth routes: sign-in success sets the cookies; the same `INVALID_CREDENTIALS` for an unknown user and a wrong password; lockout after 5 failures with `ACCOUNT_LOCKED`; refresh rotation, family revocation on reuse, and the 7-day absolute family lifetime; a forced password change blocks other routes; a password under 12 characters, on the common list or equal to the email is rejected; CSRF missing gives 403; and an audit row exists for each case, in `backend/test/api/identity/auth.api.spec.ts` *(FR-065, R-05, R-07)*
- [X] T036 Implement the API test harness: refuse any database whose name does not end in `_test`, migrate once, `TRUNCATE` between files, factories for offices, users, roles, teams, systems and categories, and `signInAs(role, office)` returning an agent with cookies and CSRF, in `backend/test/api/support/` *(constitution §V)*
- [X] T037 Implement the development and test seed: the NHQ tree with two regions, each with a district and a station; the eight FR-002 categories with their handling types and prompts; four sample systems (one with no default team); two teams (tiers 1 and 2); one user per role per region, using `*.test@isupport.local`; and default settings, in `backend/prisma/seed.ts` *(FR-002, quickstart §4)*
- [X] T038 [P] Implement the scheduler framework: a `JobRunner` with `SKIP LOCKED` claiming helpers, `@nestjs/schedule` registration, and a `jobs:run <job> --now=<offset>` CLI for tests and quickstart, in `backend/src/modules/jobs/job-runner.ts` and `backend/src/cli/run-job.ts` *(R-02)*

### Frontend platform (design system is approved)

- [X] T039 Translate the design-system tokens (colour §2 including dark §2.4, type §3 with Public Sans via `@fontsource-variable/public-sans`, spacing, radius and elevation §4) into CSS variables in `frontend/src/styles/theme.css`, and configure Tailwind v4 `@theme` in `frontend/src/styles/index.css`, with no hex values outside this file *(constitution §VI, FR-080)*
- [X] T040 Initialise the shadcn/ui primitives on `@base-ui/react` (button, input, textarea, select, radio-group, checkbox, dialog, alert-dialog, dropdown-menu, tabs, tooltip, toast, table, badge, skeleton) in `frontend/src/components/ui/`, styled with the tokens per design-system §7 *(constitution §VI)*
- [X] T041 [P] Implement `StatusBadge` and `PriorityBadge`, which read only the shared metadata from T014 and always show text and an icon, in `frontend/src/components/common/StatusBadge.tsx` and `PriorityBadge.tsx`, with component tests in `StatusBadge.test.tsx` *(FR-083, FR-080)*
- [X] T042 [P] Implement `DataView`, which enforces the loading, empty, error (with retry) and success states of design-system §7.7 and wireframe W7, in `frontend/src/components/common/DataView.tsx`, with component tests in `DataView.test.tsx` *(FR-082)*
- [X] T043 [P] Implement `FormField`, `ErrorSummary` (focus on submit, linking to the fields) and `ConfirmDialog` in `frontend/src/components/common/`, with component tests covering labels, `aria-describedby` and focus management *(FR-080, FR-082)*
- [X] T044 [P] Implement `PageHeader`, `Breadcrumbs`, `EmptyState`, the not-found, no-access, error and maintenance pages (S17) in `frontend/src/components/common/` and `frontend/src/pages/system/` *(FR-063, FR-082)*
- [X] T045 Implement the axios client with `withCredentials`, the `X-CSRF-Token` header, a single-flight refresh on `TOKEN_EXPIRED` (FIIS pattern), and typed envelope errors, in `frontend/src/service/http.ts` *(R-07, R-22)*
- [X] T046 Implement the session store (`/auth/me`), the `RequireAuth` and `RequirePermission` route wrappers (which show the not-found page when access is denied), and a router skeleton with every IA §1 route as a placeholder, in `frontend/src/features/auth/session.ts` and `frontend/src/router.tsx` *(FR-063, IA §1)*
- [X] T047 Implement `AppShell` (navy top bar with the 3 px brand rule, a sidebar that collapses to a rail and is remembered, a mobile drawer, the requester-only bottom tab bar, and navigation built from permissions per IA §2.2) in `frontend/src/components/layout/` *(FR-081, IA §2)*
- [X] T048 [P] Implement the shared Manila date formatting component `<Time value>` with absolute and relative forms in `frontend/src/components/common/Time.tsx` *(NFR-007)*

**Checkpoint**: `npm run lint && npm run typecheck && npm test && npm run test:api && npm run build` passes on the empty app. Sign-in works for seeded users. Any route without a declaration fails startup.

---

## Phase 3: User Story 6 - Manage users, offices, teams and the system catalog (Priority: P1)

**Goal**: administrators maintain the office hierarchy, users and roles, teams, the catalog, categories and settings, and identity is complete (reset, initial-set, MFA, bulk import).

**Independent Test**: quickstart V10, V11 and V12. Create an office, a user with Support Agent, team membership and a system with a default team, then deactivate the user. The user cannot sign in, their history is kept, and their open assignments are flagged.

### Design gate

- [X] T049 [US6] 🎨 DESIGN GATE: draw the wireframes for S01 (sign-in, forgot password, reset or set password, forced change, MFA challenge), S09 (profile, change password, MFA enrolment with QR code and recovery codes), S11 (office tree with a detail pane), S12 (teams, systems and categories list → detail), and S13 (settings) as W8–W12 in `docs/ux/wireframes.md`, then get **PO approval** recorded in `docs/ux/README.md` *(constitution §VI)*

### Tests (write first)

- [X] T050 [P] [US6] Unit tests for the office hierarchy rules (the level must be the parent's plus one, NHQ has no parent, a subtree move rewrites the paths, deactivation is blocked by active children or users) in `backend/src/modules/organization/domain/office-hierarchy.spec.ts` *(FR-062)*
- [X] T051 [P] [US6] API tests for `/admin/offices*` and `/admin/units*`: allowed admin, denied agent, an office outside a regional admin's subtree returns 404, and an audit row on every write; plus `GET /admin/:resource/:id/audit` (admin and auditor allowed, agent denied, out-of-scope record 404), in `backend/test/api/organization/offices.api.spec.ts` *(FR-062, FR-063, US6 scenario 3)*
- [X] T052 [P] [US6] API tests for `/admin/users*` (create, update, roles, deactivate, reactivate, reset-password, unlock, reset-mfa): scope limits, no granting of roles beyond the admin's own scope, create delivering an INITIAL_SET token, deactivation revoking sessions and flagging assignments, allowed/denied/404 cases, in `backend/test/api/organization/users.api.spec.ts` *(FR-064, FR-065, US6 scenarios 1–3)*
- [X] T053 [P] [US6] API tests for `/admin/teams*`, `/admin/systems*`, `/admin/categories*` and `/admin/settings*` (allowed/denied, the lead must be a member holding TEAM_LEAD, an inactive system hidden from `/catalog/systems`), in `backend/test/api/catalog/admin-catalog.api.spec.ts` *(FR-067, US6 scenario 4)*
- [X] T054 [P] [US6] API tests for forgot and reset password (an identical 202 for unknown accounts, single use, expiry, invalidation of other tokens, rate limits) and for MFA (enrol, activate, challenge at sign-in, recovery code used once, `MFA_ENROLLMENT_REQUIRED` for admins when enforced), in `backend/test/api/identity/password-mfa.api.spec.ts` *(FR-065a, FR-065b)*
- [X] T055 [P] [US6] Unit tests for TOTP against the RFC 6238 test vectors, with ±1 step drift, in `backend/src/modules/identity/domain/totp.spec.ts` *(FR-065b, R-06)*
- [X] T056 [P] [US6] API tests for bulk import (preview with valid and invalid rows and reasons, out-of-scope office codes rejected, commit creating users and an INITIAL_SET email per user, a formula-injection-safe result CSV, a 5,000-row limit), in `backend/test/api/organization/user-import.api.spec.ts` *(FR-064, R-19)*

### Implementation

- [X] T057 [P] [US6] Create the `SupportTeam`, `TeamMember`, `InformationSystem`, `Category`, `PasswordToken` and `MfaRecoveryCode` models and migration `0002_catalog_identity`, per DM:SupportTeam.tier, DM:SupportTeam.leadUserId, DM:InformationSystem.name, DM:InformationSystem.defaultTeamId, DM:Category.handlingType, DM:Category.isComplaint and DM:PasswordToken.purpose, in `backend/prisma/models/catalog.prisma` and `identity.prisma` *(FR-002, FR-065a, FR-067)*
- [X] T058 [US6] Implement the pure hierarchy rules and path rewriting in `backend/src/modules/organization/domain/office-hierarchy.ts` (to pass T050) *(FR-062, R-09)*
- [X] T059 [US6] Implement the offices and units repository, service and controller (tree, CRUD, move, deactivate; audit in the same transaction) in `backend/src/modules/organization/offices/` *(FR-062, FR-060)*
- [X] T060 [US6] Implement the users repository, service and controller: create with only the DM:User fields allowed by FR-066 (DM:User.contactNumber format, DM:User.unitId within the office) and an INITIAL_SET token email (or, until T123/T124 land, the T066 temporary-password fallback), a roles PUT, a roles or office change revoking the user's sessions, deactivate (revoke sessions, set DM:Ticket.needsReassignment on open assignments (also when the user's office changes), enqueue `ASSIGNMENTS_NEED_REASSIGNMENT`), reactivate, unlock, reset-mfa, and admin reset-password setting `DM:Credential.mustChangePassword`, in `backend/src/modules/organization/users/` *(FR-064–FR-066, US6 scenario 2)*
- [X] T061 [P] [US6] Implement the shared admin schemas (`CreateOfficeInput`, `CreateUserInput`, `SetRolesInput`, `TeamInput`, `SystemInput`, `CategoryInput`, `ImportUserRow`) in `shared/src/schemas/admin.ts` *(constitution §IV)*
- [X] T062 [US6] Implement the teams, systems and categories modules (CRUD and deactivate, member management per DM:TeamMember role rule, lead validation per DM:SupportTeam.leadUserId) and `/catalog/categories|systems|priorities` for forms, in `backend/src/modules/catalog/` *(FR-002, FR-021, FR-067)*
- [X] T063 [US6] Implement the `/admin/settings` controller using the T031 service, with audit `SETTING_CHANGED`, in `backend/src/modules/settings/settings.controller.ts` *(FR-035, FR-060)*
- [X] T064 [US6] Implement password tokens (32 bytes, hashed, 30-minute RESET and 72-hour INITIAL_SET, single use) and `/auth/forgot-password` and `/auth/reset-password` (FR-065 password policy) with a constant-time uniform response, in `backend/src/modules/identity/password-token.service.ts` and `auth.controller.ts` *(FR-065a, R-06)*
- [X] T065 [US6] Implement TOTP on `node:crypto`, the AES-256-GCM secret encryption for DM:Credential.mfaSecretEnc, the hashed recovery codes, `/auth/mfa/enroll|activate|verify`, and enforcement from `security.mfaRequiredForAdmins`, in `backend/src/modules/identity/domain/totp.ts` and `mfa.service.ts` *(FR-065b, R-06)*
- [X] T066 [US6] Implement bulk import preview and commit with csv-parse, scope checks, batches of 500 per transaction, a `USER_IMPORT_BATCH` audit entry, INITIAL_SET token emails (queued; uses the T123/T124 outbox once present, otherwise falls back to the admin setting temporary passwords, marked `shortcut:` in code), and the result CSV with a formula guard, in `backend/src/modules/organization/users/import/` *(FR-064, R-19)*
- [X] T067 [US6] Implement the admin audit-history endpoint `GET /admin/:resource/:id/audit` in `backend/src/modules/audit/audit.controller.ts` *(IA §4.4, FR-060)*
- [X] T068 [US6] Frontend S01: sign-in, MFA challenge, forgot password, reset or set password, and forced change pages in `frontend/src/features/auth/pages/` (depends on T049) *(FR-065, FR-065a, FR-065b)*
- [X] T069 [US6] Frontend S09: the profile page with change password and MFA enrolment (QR via `qrcode`, manual key fallback, a recovery-codes dialog) in `frontend/src/features/profile/` (depends on T049) *(FR-065b, FR-066)*
- [X] T070 [US6] Frontend S10: the users list, detail with roles and actions, and the bulk import wizard per wireframe W6, in `frontend/src/features/admin/users/` *(FR-064)*
- [X] T071 [US6] Frontend S11: the office tree with a detail pane, move, and deactivate with confirmation, in `frontend/src/features/admin/offices/` (depends on T049) *(FR-062)*
- [X] T072 [US6] Frontend S12 and S13: teams, systems, categories and settings using list → detail with a sticky save bar and audit history, in `frontend/src/features/admin/{teams,systems,categories,settings}/` (depends on T049) *(FR-067, FR-035)*
- [X] T073 [US6] E2E: an admin creates an office, a user, a team membership and a system, then deactivates the user, who can no longer sign in; plus a lockout flow and forced first password change, in `e2e/tests/admin-and-auth.spec.ts` *(constitution §V, quickstart V10, V12)*

**Checkpoint**: US6 passes quickstart V10–V12 on its own.

---

## Phase 4: User Story 1 - Submit a concern and track it (Priority: P1) 🎯 MVP

**Goal**: a requester submits a ticket with attachments, receives `ISP-YYYY-NNNNNN`, and tracks the status and history in My tickets.

**Independent Test**: quickstart V1–V3. This works before any support workflow exists.

### Tests (write first)

- [X] T074 [P] [US1] Unit tests for the reference number format and year rollover (Manila year) in `backend/src/modules/tickets/domain/reference-number.spec.ts` *(FR-004)*
- [X] T075 [P] [US1] Unit tests for file sniffing: PNG, JPEG, WebP and PDF signatures; DOCX, XLSX and PPTX by ZIP plus `[Content_Types].xml`; macro-enabled files rejected; a renamed exe rejected; TXT and LOG requiring valid UTF-8 with no NUL bytes; safe display names; in `backend/src/modules/attachments/domain/file-type.spec.ts` *(FR-005, R-11)*
- [X] T076 [P] [US1] Unit tests for `ticketVisibilityWhere` and `canSeeTicket`, covering every relation in contracts/authorization-matrix.md §2 and the "nobody else, including same-office colleagues" case, in `backend/src/modules/tickets/domain/ticket-visibility.spec.ts` *(FR-069, R-08)*
- [X] T077 [P] [US1] API tests for `/attachments` (staging, 413, 415, 422 for EICAR, PENDING_SCAN when clamd is down, a download audited with `nosniff`, another user's attachment returning 404) in `backend/test/api/attachments/attachments.api.spec.ts` *(FR-005, FR-060, edge case: malicious files)*
- [X] T078 [P] [US1] API tests for `POST /tickets` (valid creation routed to the default team or to triage, validation errors per field, an inactive system rejected, too many attachments per message or per ticket rejected, the FR-010 rate limit returning 429, Idempotency-Key returning the same reference on retry), `GET /tickets/mine` (own only, status filter, search by reference and subject), `GET /tickets/:ref` (requester projection with no assignee or notes, another requester gets 404), and `GET /tickets/:ref/timeline` and requester `POST /tickets/:ref/messages` (allowed requester, denied non-owner role, out-of-scope 404, blocked on Closed or Rejected), in `backend/test/api/tickets/intake.api.spec.ts` *(FR-001–FR-010, FR-023, FR-069a)*

### Implementation

- [X] T079 [P] [US1] Create the `Ticket`, `TicketEvent`, `Message`, `Attachment`, `TicketLink` and `TicketNumberCounter` models and migration `0003_tickets`, per DM:Ticket.referenceNumber, DM:Ticket.subject, DM:Ticket.description, DM:Ticket.status, DM:Ticket.priority, DM:Ticket.officeId, DM:Ticket.categoryNameSnapshot, DM:Ticket.version, DM:Ticket.needsReassignment, DM:Ticket.requesterUrgency, DM:Ticket.assigneeId, DM:Message.kind, DM:Message.body, DM:Attachment.mimeType, DM:Attachment.scanStatus, DM:Attachment.storageKey, DM:TicketEvent.type, DM:TicketEvent.visibleToRequester and DM:TicketLink.type; with the raw SQL generated `searchVector` plus a GIN index, every index in data-model §3, and an append-only trigger on `TicketEvent`, in `backend/prisma/models/tickets.prisma` and `backend/prisma/migrations/0003_tickets/` *(FR-004, FR-008, R-15)*
- [X] T080 [P] [US1] Implement the shared ticket schemas `CreateTicketInput` (subject per DM:Ticket.subject, description per DM:Ticket.description, optional urgency per DM:Ticket.requesterUrgency, up to `attachment.maxPerMessage` ids), `MyTicketsQuery`, `TicketSummaryRequester` and `TicketDetailRequester` in `shared/src/schemas/tickets.ts` *(FR-001, FR-007)*
- [X] T081 [US1] Implement `nextReferenceNumber(tx, at)` with the counter upsert in `backend/src/modules/tickets/domain/reference-number.ts` (to pass T074) *(FR-004, R-10)*
- [X] T082 [US1] Implement the `AttachmentStorage` port with the filesystem driver (`UPLOAD_DIR`, random 128-bit keys, sha256) in `backend/src/modules/attachments/storage/` *(FR-005, R-11)*
- [X] T083 [US1] Implement the `MalwareScanner` port, the clamd INSTREAM driver on `node:net`, and a `NoopScanner` that is refused in production, in `backend/src/modules/attachments/scanner/` *(constitution §II, R-11)*
- [X] T084 [US1] Implement file sniffing in `backend/src/modules/attachments/domain/file-type.ts` (to pass T075), then the attachments service and controller (stage, delete-staged, an authorised download checking `canSeeTicket` and message kind, an audit `ATTACHMENT_DOWNLOADED`, the response headers in research R-11) in `backend/src/modules/attachments/` *(FR-005, FR-060)*
- [X] T085 [US1] Implement the ticket visibility predicate and the requester and staff projections (the requester projection drops the assignee and internal items and shows the team name only) in `backend/src/modules/tickets/domain/ticket-visibility.ts` and `ticket-projections.ts` (to pass T076) *(FR-041, FR-069, FR-069a)*
- [X] T086 [US1] Implement the tickets service `create` in one transaction: active category and system check, name snapshots, routing (the default team, otherwise `needsTriage`), the reference number, attaching staged files (enforcing `attachment.maxPerMessage` and `attachment.maxPerTicket`), the `SUBMITTED` and `ROUTED` events, an audit entry, and an outbox hook point; plus per-user rate limiting and the Idempotency-Key store; in `backend/src/modules/tickets/tickets.service.ts` and `tickets.repository.ts` *(FR-001–FR-004, FR-010, FR-023)*
- [X] T087 [US1] Implement `GET /tickets/mine`, `GET /tickets/:ref` and `GET /tickets/:ref/timeline` (paginated; filtered on visibility), and requester `POST /tickets/:ref/messages` (public reply only, plus attachments; blocked on closed or rejected tickets), in `backend/src/modules/tickets/tickets.controller.ts` *(FR-007–FR-009)*
- [X] T088 [US1] Frontend S03: the New ticket single-page form in three sections (category radio cards, a system combobox with "I'm not sure", a per-category description prompt, the complaint scope notice, the privacy notice above FileUpload, an error summary) and the confirmation page, per wireframes W1 and W2, in `frontend/src/features/tickets/new/` *(FR-001–FR-006, FR-003)*
- [X] T089 [P] [US1] Frontend `FileUpload` (staged upload with progress, retry, remove, and client-side size and type hints that never replace server checks) in `frontend/src/components/common/FileUpload.tsx` *(FR-005, edge case: upload failure)*
- [X] T090 [US1] Frontend S04 My tickets (status filter and search, DataView) and S05 requester ticket detail (mobile-first per W4: timeline, reply composer, attachments, "Support team: <name>"), in `frontend/src/features/tickets/mine/` and `frontend/src/features/tickets/detail/requester/` *(FR-007, FR-081, FR-069a)*
- [X] T091 [US1] E2E: submit with an attachment, then see the ticket in My tickets and in detail; a validation run; an EICAR rejection; an axe scan of the New ticket page at desktop and 390 px, in `e2e/tests/intake.spec.ts` *(quickstart V1–V3, SC-001, FR-080)*

**Checkpoint**: the MVP intake works. Requesters can submit and track tickets without any staff workflow.

---

## Phase 5: User Story 2 - Triage and assign incoming tickets (Priority: P1)

**Goal**: Triage Officers and Team Leads correct, prioritise, assign or reject tickets, including duplicates and bulk actions.

**Independent Test**: quickstart V4 and V5.

### Design gate

- [X] T092 [US2] 🎨 DESIGN GATE: draw the assign, reassign and escalate dialogs, the reject-with-duplicate dialog, and the triage bulk-action bar (IA §4.3) as W13–W14 in `docs/ux/wireframes.md`, then get **PO approval** in `docs/ux/README.md` *(constitution §VI; README "dialogs to detail in planning")*

### Tests (write first)

- [X] T093 [P] [US2] Table-driven unit tests for `TRANSITIONS` and `assertTransition`, covering every action in contracts/authorization-matrix.md §3 from every status for every relation, in `backend/src/modules/workflow/domain/transitions.spec.ts` *(FR-030, FR-031)*
- [X] T094 [P] [US2] API tests for `assign`, `reclassify`, `set-priority`, `reject` (with a duplicate link), `links`, `bulk/reject` and `bulk/assign`, and `GET /tickets?preset=triage|all`: allowed triage and lead, a denied agent or requester leaving the ticket unchanged, an out-of-scope ticket returning 404, a stale `expectedVersion` returning 409 `TICKET_CHANGED` with `current`, in `backend/test/api/workflow/triage.api.spec.ts` *(FR-020–FR-024, US2 scenarios 1–4)*

### Implementation

- [X] T095 [US2] Implement the pure transitions module (`TRANSITIONS`, `actorRelations(actor, ticket)`, `assertTransition`) in `backend/src/modules/workflow/domain/transitions.ts` (to pass T093) *(FR-030, FR-031, R-14)*
- [X] T096 [US2] Implement the workflow repository's guarded update (`UPDATE … WHERE id AND version`, increments the version, returns null on a conflict) and the event writer, in `backend/src/modules/workflow/workflow.repository.ts` *(R-13, FR-008)*
- [X] T097 [US2] Implement the shared schemas `AssignInput`, `ReclassifyInput`, `SetPriorityInput`, `RejectInput` (reason per DM:Ticket.rejectionReason, note per DM:Ticket.rejectionNote), `BulkRejectInput` (at most 100 items), `TicketListQuery` and `TicketSummaryStaff` in `shared/src/schemas/workflow.ts` *(FR-020–FR-024)*
- [X] T098 [US2] Implement the workflow service actions `assign` (DM:Ticket.assigneeId must be a member of the team), `reclassify`, `setPriority`, `reject` (with a DUPLICATE_OF link and an event on the original), `link`, and bulk actions (at most 100; per-item results; failed items skipped, successes committed together per data-model § State transitions), each writing a TicketEvent, an audit entry and outbox notifications, in `backend/src/modules/workflow/workflow.service.ts` and `workflow.controller.ts` *(FR-020–FR-024, FR-060)*
- [X] T099 [US2] Implement `GET /tickets` with the presets `queue_me`, `queue_team`, `triage` and `all` and the full filter set (including `needsReassignment`, shown in the Team Lead's queue), combining visibility and the full-text search (TypedSQL, parameterised) with exact reference short-circuiting, as one `TicketListQueryBuilder` reused later by dashboards, in `backend/src/modules/tickets/list/ticket-list.query.ts` and `backend/prisma/sql/searchTickets.sql` *(FR-020, FR-052, R-15)*
- [X] T100 [US2] Frontend S07 TicketList, shared by Work queue, Triage and All tickets with preset filters and columns per W5, in `frontend/src/features/tickets/list/` *(FR-020, IA §4.3)*
- [X] T101 [US2] Frontend triage dialogs (assign, reclassify, reject or duplicate) and the bulk bar, with "This ticket changed" handling on 409, in `frontend/src/features/tickets/triage/` (depends on T092) *(FR-020–FR-024, edge case: concurrent edits)*
- [X] T102 [US2] E2E: triage assigns one ticket and rejects another as a duplicate; the requester sees the reason and the link; another region's triage officer gets not-found on the ticket **and on its attachment download link**, and so does another requester, in `e2e/tests/triage.spec.ts` *(quickstart V4, V5, SC-006, constitution §V attachment download permissions)*

**Checkpoint**: tickets get owners. Scope 404s are verified.

---

## Phase 6: User Story 3 - Work on a ticket and communicate (Priority: P1)

**Goal**: agents start work, exchange public replies and internal notes, wait on the requester, and resolve with a summary. Leads reassign and escalate. Content can be redacted.

**Independent Test**: quickstart V6 and V8.

### Tests (write first)

- [X] T103 [P] [US3] API tests for `start`, `await-requester`, `resume`, `resolve` (blocked without a summary), `reassign` and `escalate` (which requires a target), messages (a requester attempting an internal note gets 403; the note is absent from the requester's detail, timeline and attachments), `firstResponseAt` set once, a requester reply on PENDING moving the ticket to IN_PROGRESS, and `GET /tickets/:ref/assignable` (lead and triage allowed, requester denied, out-of-scope 404), in `backend/test/api/workflow/work.api.spec.ts` *(FR-022, FR-025, FR-031, FR-033, FR-041, US3 scenarios 1–5)*
- [X] T104 [P] [US3] API tests for redaction (Admin and own-team Lead allowed, Agent denied, allowed on Closed tickets, the content replaced, the file deleted, a TicketEvent plus AuditEntry with no removed content), in `backend/test/api/workflow/redaction.api.spec.ts` *(FR-034, R-18)*

### Implementation

- [X] T105 [US3] Implement the workflow actions `start`, `awaitRequester` (posting a public message, setting DM:Ticket.pendingSince), `resume`, `resolve` (DM:Ticket.resolutionSummary required), `reassign` and `escalate`, setting DM:Ticket.firstResponseAt on the first requester-visible support action, in `backend/src/modules/workflow/workflow.service.ts` *(FR-022, FR-025, FR-031, FR-033)*
- [X] T106 [US3] Implement staff messages: internal note or public reply chosen by permission, attachments, an automatic `resume` on a requester reply via a guarded update, and `firstResponseAt` on the first staff public reply, in `backend/src/modules/tickets/messages.service.ts` *(FR-009, FR-033, FR-041)*
- [X] T107 [US3] Implement redaction (description, message or attachment; storage deletion; event plus audit; allowed on closed and rejected tickets) in `backend/src/modules/workflow/redaction.service.ts` *(FR-034, R-18)*
- [X] T108 [US3] Implement `GET /tickets/:ref/assignable` (the in-scope teams and their active members) in `backend/src/modules/workflow/workflow.controller.ts` *(FR-022)*
- [X] T109 [US3] Frontend S06 staff ticket detail per W3: two columns, the timeline with amber internal notes, a composer starting in Internal note, the "Wait for the requester's reply" toggle, a Mark resolved dialog requiring a summary, a side panel (priority, team, assignee, reassign and escalate dialogs from T092), a redact action with confirmation, and 409 handling, in `frontend/src/features/tickets/detail/staff/` *(FR-022, FR-025, FR-041, FR-082)*
- [X] T110 [US3] E2E: the work loop with a visibility check from both views, plus two-session concurrent assignment conflicting, in `e2e/tests/work-loop.spec.ts` *(quickstart V6, V8, constitution §V)*

---

## Phase 7: User Story 4 - Confirm, close or reopen (Priority: P1)

**Goal**: requesters confirm or reopen within the window. Resolved and pending tickets auto-close, with a reminder.

**Independent Test**: quickstart V7.

### Tests (write first)

- [X] T111 [P] [US4] API tests for `confirm` (makes the ticket read-only; later messages and actions are rejected), `reopen` (with a reason, the same assignee, DM:Ticket.reopenCount incremented, 410 `REOPEN_WINDOW_EXPIRED` after `ticket.reopenWindowDays`), and creating a ticket with `relatedToReference` to a closed ticket, in `backend/test/api/workflow/close-reopen.api.spec.ts` *(FR-032, FR-034, FR-035, US4 scenarios 1, 2 and 4)*
- [X] T112 [P] [US4] Job tests for auto-close of Resolved tickets after `ticket.autoCloseResolvedDays`, the Pending reminder `pendingReminderDaysBefore` days before closing, auto-close of Pending tickets after `autoClosePendingDays`, idempotence when run twice, and `SKIP LOCKED` under two concurrent runners, in `backend/test/api/jobs/auto-close.api.spec.ts` *(FR-035, US4 scenario 3)*

### Implementation

- [X] T113 [US4] Implement `confirm` and `reopen` (window check, DM:Ticket.closedBy, the `REOPENED` event), plus the creation link via DM:Ticket.relatedToTicketId, in `backend/src/modules/workflow/workflow.service.ts` and `tickets.service.ts` *(FR-032, US4)*
- [X] T114 [US4] Implement the auto-close and reminder jobs (exact N × 24 h periods per research R-16, the `AUTO_CLOSED` event, notifications), registered every 15 minutes, in `backend/src/modules/workflow/jobs/auto-close.job.ts` *(FR-035, R-02)*
- [X] T115 [US4] Frontend: the requester Resolved banner with Confirm fixed, Still a problem (a reason dialog) and the expired-window guidance to "Create related ticket"; the read-only banner on Closed and Rejected tickets, in `frontend/src/features/tickets/detail/requester/` (the requester dashboard's confirm actions are built in T136) *(FR-032, FR-034, edge case: stale reopen)*
- [X] T116 [US4] E2E: confirm one ticket, reopen another, and run `jobs:run auto-close --now=+8d` for a third, in `e2e/tests/close-reopen.spec.ts` *(quickstart V7, constitution §V)*

---

## Phase 8: User Story 5 - Notifications (Priority: P1)

**Goal**: in-app and email notifications for the FR-040 events, delivered through a transactional outbox.

**Independent Test**: quickstart V9. Each event reaches the right recipients only, the actor is never notified, and internal notes never notify the requester.

### Design gate

- [X] T117 [US5] 🎨 DESIGN GATE: draw the notification bell dropdown and the S08 notification centre, plus the email template layout (minimal content), as W15 in `docs/ux/wireframes.md`, then get **PO approval** *(constitution §VI)*

### Tests (write first)

- [X] T118 [P] [US5] Unit tests for `resolveRecipients`, covering every row of contracts/notification-events.md: the actor excluded, inactive users excluded, internal notes never reaching the requester, de-duplication, in `backend/src/modules/notifications/domain/resolve-recipients.spec.ts` *(FR-040–FR-042)*
- [X] T119 [P] [US5] Unit tests for the email payload builder (only the allow-listed fields; no subject, description or body), in `backend/src/modules/notifications/domain/email-payload.spec.ts` *(FR-042)*
- [X] T120 [P] [US5] API and job tests: in-app rows created in the same transaction; `/notifications` only for oneself; another user's notification id returning 404; mark read and read-all; with SMTP down the action still succeeds and the email retries with backoff, is sent exactly once after recovery, and expires once stale, in `backend/test/api/notifications/notifications.api.spec.ts` *(FR-043, FR-044, US5 scenarios 1–3)*

### Implementation

- [X] T121 [P] [US5] Create the `Notification` and `EmailOutbox` models and migration `0004_notifications`, per DM:Notification and DM:EmailOutbox.status with their unique and index definitions, in `backend/prisma/models/notifications.prisma` *(FR-040, R-12)*
- [X] T122 [US5] Implement `resolveRecipients` and `buildEmailPayload` in `backend/src/modules/notifications/domain/` (to pass T118 and T119) *(FR-040–FR-042)*
- [X] T123 [US5] Implement `NotificationsService.emit(tx, event)`, which writes the in-app rows and outbox rows inside the caller's transaction, and wire it into every hook point in the tickets, workflow, jobs and users services, removing the T066/T060 temporary-password `shortcut:`, in `backend/src/modules/notifications/notifications.service.ts` *(FR-040, FR-043, R-12)*
- [X] T124 [US5] Implement the outbox worker (nodemailer SMTP transport, every 30 s plus a post-commit nudge, `SKIP LOCKED`, the backoff schedule, a rate cap per minute, expiry) and the plain-text and HTML templates, in `backend/src/modules/notifications/outbox/` *(FR-043, R-12, edge case: notification backlog)*
- [X] T125 [US5] Implement `/notifications`, `/notifications/unread-count`, `/:id/read` and `/read-all` in `backend/src/modules/notifications/notifications.controller.ts` *(FR-044)*
- [X] T126 [US5] Frontend: the notification bell polling every 60 s with the latest 10 and Mark all read, and the S08 centre page, in `frontend/src/features/notifications/` (depends on T117) *(FR-044, IA §2.3)*
- [X] T127 [US5] E2E: a staff reply notifies the requester in-app and in Mailpit; an internal note produces nothing for the requester; stopping and restarting Mailpit delivers the email exactly once, in `e2e/tests/notifications.spec.ts` *(quickstart V9)*

---

## Phase 9: User Story 7 - Audit trail (Priority: P1)

**Goal**: auditors and admins search a tamper-resistant record of security-relevant actions.

**Independent Test**: quickstart V13.

### Design gate

- [X] T128 [US7] 🎨 DESIGN GATE: draw the S14 audit log (filters, a required date range, a before/after detail drawer) as W16 in `docs/ux/wireframes.md`, then get **PO approval** *(constitution §VI)*

### Tests (write first)

- [X] T129 [P] [US7] API tests for `GET /audit`: auditor and admin allowed, agent denied, office-scoped results, the date range required and capped at 366 days, filters by actor, action and target; no write route exists (the route table is asserted); a direct SQL UPDATE or DELETE fails through the trigger, in `backend/test/api/audit/audit.api.spec.ts` *(FR-060, US7 scenarios 1 and 2)*
- [X] T130 [P] [US7] Coverage test asserting that every FR-060 action (login success, failure and lock, password change and reset, MFA, user, role, office, team, system, category and setting changes, each ticket action, downloads, redactions, import) writes an AuditEntry, in `backend/test/api/audit/audit-coverage.api.spec.ts` *(FR-060, SC-002)*

### Implementation

- [X] T131 [US7] Implement the audit repository, service and controller `GET /audit` with scoping on DM:AuditEntry.officeId and the indexed filters, in `backend/src/modules/audit/` *(FR-060)*
- [X] T132 [US7] Frontend S14 audit log page in `frontend/src/features/audit/` (depends on T128) *(US7)*

---

## Phase 10: User Story 8 - Role-based dashboards (Priority: P1, basic)

**Goal**: each role lands on a dashboard whose every figure links to the matching filtered list.

**Independent Test**: quickstart V14. Every count equals the total of the list it links to.

### Design gate

- [X] T133 [US8] 🎨 DESIGN GATE: draw the agent, team-lead, triage and management dashboards (IA §3.2–3.5) with a "View as table" alternative for every chart, plus role tabs for users with several roles, as W17–W18 in `docs/ux/wireframes.md`, then get **PO approval** *(constitution §VI)*

### Tests (write first)

- [X] T134 [P] [US8] API tests: for each dashboard endpoint, allowed and denied roles, scope, and **count = `GET /tickets` total for the returned `listQuery`** across seeded data, plus the requester's "waiting for your reply" listed first, in `backend/test/api/dashboards/dashboards.api.spec.ts` *(FR-050, FR-052, US8 scenarios 1 and 2)*

### Implementation

- [X] T135 [US8] Implement the dashboards service using the T099 `TicketListQueryBuilder` for every figure, returning `{count, listQuery}`, with the requester, agent, team-lead, triage and management endpoints, in `backend/src/modules/dashboards/` *(FR-050)*
- [X] T136 [US8] Frontend: the requester dashboard per the approved prototype, including the Resolved confirm and reopen actions from T115, in `frontend/src/features/dashboards/requester/` *(FR-050)*
- [X] T137 [US8] Frontend: the agent, lead, triage and management dashboards with recharts and table alternatives, and role tabs, in `frontend/src/features/dashboards/` (depends on T133) *(FR-050, FR-080)*
- [X] T138 [US8] E2E: sign in as each role, click each figure, and assert the list total matches, in `e2e/tests/dashboards.spec.ts` *(quickstart V14)*

---

## Phase 11: P1 Hardening & Release Readiness (cross-cutting)

**Purpose**: the release gates for P1 *(constitution: Quality Gates; NFR-001–NFR-006; SC-006, SC-007)*

- [x] T139 [P] Accessibility: an axe scan, tagged `@a11y`, of every P1 page at desktop and 390 px, a keyboard-only walkthrough of the four key flows, and fixes, in `e2e/tests/a11y.spec.ts` *(FR-080, FR-081, SC-007)*
- [x] T140 [P] Authorization sweep: a test that enumerates every registered route and asserts that the API suite contains allowed, denied and out-of-scope cases for each (via tags), in `backend/test/api/security/route-coverage.api.spec.ts` *(constitution §V, SC-006)*
- [x] T141 [P] Security headers and CSRF regression tests (CSP, HSTS, nosniff, frame-ancestors, a cross-origin POST rejected), plus an XSS probe confirming a stored `<script>` in a subject or message renders as text, in `backend/test/api/security/headers-xss.api.spec.ts` and `e2e/tests/xss.spec.ts` *(NFR-002)*
- [x] T142 Performance: the seed script `npm run perf:seed` (300k tickets, 3M events) in `backend/prisma/perf-seed.ts`, the k6 scenarios in `perf/lists.js` and `perf/detail.js`, a run at 500 virtual users, and index tuning until p95 is under 2 s *(NFR-003, NFR-004)*
- [x] T143 [P] Documentation: `docs/ARCHITECTURE.md` and `docs/DATA_MODEL.md` in the FIIS format, marking what is planned and what is implemented, and the README quickstart *(constitution §VIII)*
- [x] T144 [P] Write the security checklist and the pre-release review (OWASP ASVS L2 items mapped to the controls), with open items tracked, in `docs/security/checklist.md` *(NFR-002, constitution: Quality Gates)*
- [x] T145 Privacy: draft the PIA inputs (data inventory, flows, retention TBD, access matrix) for the DPO in `docs/privacy/pia-inputs.md` *(NFR-001)*
- [ ] T146 Hosting runbook and ADR-005 after PO-3 is decided (reverse proxy TLS, clamd, the SMTP relay, a backup job for the database plus `UPLOAD_DIR`, a restore test procedure, Postgres memory settings and the `perf/` load test rerun on the deployment server) in `docs/adr/ADR-005-hosting.md` and `docs/ops/runbook.md` *(NFR-005, NFR-006, R-20)*
- [ ] T174 Usability test for SC-001: a protocol, at least 5 representative personnel submitting a ticket with an attachment, timings and findings, in `docs/validation/usability-sc001.md` *(SC-001, constitution §I manual verification)*
- [ ] T175 In-house accessibility review (PO 2026-12-03: no outside team; a written protocol with keyboard and screen-reader passes) of sign-in, new ticket, ticket detail and work queue against WCAG 2.2 AA, with no blocking issues open, in `docs/validation/a11y-review-sc007.md` *(SC-007, FR-080)*
- [ ] T176 Plan and run the pre-release vulnerability assessment and penetration test in-house (PO 2026-12-03: no outside team; scope, test plan from the OWASP testing guide, tools, pass criteria) and track its findings to closure, in `docs/security/vapt.md` *(NFR-002, constitution: Quality Gates)*
- [ ] T147 Run the full quickstart validation V1–V16 and the gate command, and record the results in `specs/001-isupport-core/checklists/release-p1.md` *(constitution §V)*

**Checkpoint**: P1 release candidate. Production still needs PO-2 and PO-3 closed, the DPO review and the VAPT.

---

## Phase 12: User Story 9 - SLA targets and escalation (Priority: P2)

**Goal**: response and resolution targets per priority, counted in office hours (Critical 24/7), paused while Pending, with at-risk and breach indicators and escalation.

**Independent Test**: the spec's US9 test. Configure targets, advance time, and check the indicators, notifications and the pause.

- [ ] T148 [US9] 🎨 DESIGN GATE: draw the SLA settings, the holiday calendar and the SLA indicator placements (design-system §6.3) as W19 in `docs/ux/wireframes.md`, then get **PO approval**, including the agreed target values *(constitution §VI, spec Assumptions)*
- [ ] T149 [P] [US9] Unit tests for `businessDuration` and `addBusinessMinutes` (weekends, holidays, 08:00 and 17:00 boundaries, 24/7 for Critical, a Pending pause) in `shared/src/time/business-hours.spec.ts` *(FR-070)*
- [ ] T150 [P] [US9] API and job tests for due-time calculation on create and on priority change, the at-risk threshold notifying the assignee, a breach notifying the lead and recording `slaBreachedAt`, pause accounting, and `/admin/sla-policies` and `/admin/holidays` (admin allowed, agent denied, out-of-scope admin 404 where applicable), in `backend/test/api/sla/sla.api.spec.ts` *(FR-070, FR-071)*
- [ ] T151 [US9] Migration `0005_sla`: `SlaPolicy`, `Holiday`, and the Ticket SLA fields per data-model §6 (expand only) in `backend/prisma/models/sla.prisma` *(FR-070)*
- [ ] T152 [US9] Implement the business-hours calculator in `shared/src/time/business-hours.ts` (to pass T149) *(FR-070, R-16)*
- [ ] T153 [US9] Implement the SLA service (computing due times on workflow events, pause and resume) and the at-risk and breach job, emitting `SLA_AT_RISK` and `SLA_BREACHED`, in `backend/src/modules/sla/` *(FR-070, FR-071)*
- [ ] T154 [US9] Implement the `/admin/sla-policies` and `/admin/holidays` endpoints, and add `sla` to the staff DTOs and to the list sort, in `backend/src/modules/sla/sla.controller.ts` *(FR-070)*
- [ ] T155 [US9] Frontend: the SLA settings and holidays screens and the SLA indicator in the lists, the staff detail and the dashboards, in `frontend/src/features/sla/` (depends on T148) *(FR-071)*

---

## Phase 13: User Story 10 - Reports and analytics (Priority: P2)

**Goal**: scoped reports with spreadsheet and printable export.

**Independent Test**: the spec's US10 test. A seeded dataset gives the expected figures, and the export matches them.

- [ ] T156 [US10] 🎨 DESIGN GATE: draw the S15 reports hub and the report layouts, including the official monthly format if the PO supplies one (analysis Q20), as W20 in `docs/ux/wireframes.md`, then get **PO approval** *(constitution §VI)*
- [ ] T157 [P] [US10] API tests for each FR-051 report (known totals on fixture data, office scope, no internal notes or attachment contents in the export, 12 months under 10 s at perf scale) in `backend/test/api/reports/reports.api.spec.ts` *(FR-051, FR-052, NFR-003)*
- [ ] T158 [US10] Implement the report queries (volume, first-response and resolution times, open, pending and overdue, workload and throughput, recurring issues, reopen rate, decisions) reusing visibility, in `backend/src/modules/reporting/queries/` *(FR-051)*
- [ ] T159 [US10] Implement the export to CSV (formula guard) and XLSX, plus a printable HTML view, in `backend/src/modules/reporting/export/`, with the XLSX dependency raised for PO approval first *(FR-051, constitution §VII)*
- [ ] T160 [US10] Frontend: the reports hub and report pages with filters, charts and table alternatives, and export buttons, in `frontend/src/features/reports/` (depends on T156) *(FR-051, SC-008)*

---

## Phase 14: User Story 11 - Decisions on feature and enhancement requests (Priority: P2)

**Goal**: the System Owner records an Approved, Deferred or Declined decision with a rationale on request-type tickets.

**Independent Test**: the spec's US11 test.

- [ ] T161 [US11] 🎨 DESIGN GATE: draw the System Owner "Decisions" queue and the decision dialog as W21 in `docs/ux/wireframes.md`, then get **PO approval** *(constitution §VI)*
- [ ] T162 [P] [US11] API tests for `actions/decide` (System Owner of the system allowed, others denied with 403 or 404, request-type only, rationale required, visible to the requester, appears in reports) in `backend/test/api/workflow/decide.api.spec.ts` *(FR-072)*
- [ ] T163 [US11] Migration `0006_decisions` (DM:Ticket.decision, decisionRationale, decidedById, decidedAt) and the `decide` action in the transitions table and workflow service, in `backend/src/modules/workflow/` *(FR-072)*
- [ ] T164 [US11] Frontend: the decisions queue and dialog, and the requester decision display, in `frontend/src/features/decisions/` (depends on T161) *(FR-072)*
- [ ] T165 [P] [US11] Notification preferences (FR-045, also P2). Write first: API tests for `/profile/notification-preferences` (own only, another user's preferences unreachable, assigned-work in-app items cannot be turned off) in `backend/test/api/notifications/preferences.api.spec.ts`. Then: migration `NotificationPreference`, the `/profile/notification-preferences` endpoints, recipient resolution that honours preferences except for assigned-work in-app items, and the profile UI, in `backend/src/modules/notifications/preferences/` and `frontend/src/features/profile/` *(FR-045)*

---

## Phase 15: User Story 12 - Satisfaction feedback (Priority: P3)

**Goal**: one rating from 1 to 5 with an optional comment on each closed ticket.

**Independent Test**: the spec's US12 test.

- [ ] T166 [US12] 🎨 DESIGN GATE: draw the rating prompt after confirmation, as W22 in `docs/ux/wireframes.md`, then get **PO approval** *(constitution §VI)*
- [ ] T167 [P] [US12] API tests for `POST /tickets/:ref/rating` (requester only, closed only, once only, DM:SatisfactionRating.rating 1–5, DM:SatisfactionRating.comment optional) in `backend/test/api/feedback/rating.api.spec.ts` *(FR-073)*
- [ ] T168 [US12] Migration `0007_feedback`, plus the feedback service, controller and report figure, in `backend/src/modules/feedback/` *(FR-073)*
- [ ] T169 [US12] Frontend: the rating prompt with a skip option, in `frontend/src/features/tickets/detail/requester/Rating.tsx` (depends on T166) *(FR-073)*

---

## Phase 16: User Story 13 - Knowledge base and FAQ (Priority: P3)

**Goal**: staff publish articles; requesters browse them and get suggestions on the New ticket form.

**Independent Test**: the spec's US13 test.

- [ ] T170 [US13] 🎨 DESIGN GATE: draw the S16 help and knowledge base, the article editor, and the suggestion panel on New ticket, as W23 in `docs/ux/wireframes.md`, then get **PO approval** *(constitution §VI)*
- [ ] T171 [P] [US13] API tests for article authoring permissions, publish and retire, requesters seeing only published articles, Markdown sanitisation (an XSS probe), and suggestion relevance by system and words, in `backend/test/api/kb/kb.api.spec.ts` *(FR-074)*
- [ ] T172 [US13] Migration `0008_kb` (DM:KnowledgeArticle.slug, status, systemIds, categoryIds, searchVector), plus the KB service with full-text suggestions, in `backend/src/modules/kb/`, raising a Markdown sanitiser dependency for PO approval *(FR-074, constitution §VII)*
- [ ] T173 [US13] Frontend: the help and KB pages, the article editor, and non-blocking suggestions on the New ticket form, in `frontend/src/features/kb/` and `frontend/src/features/tickets/new/` (depends on T170) *(FR-074)*

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)** has no dependencies.
- **Foundational (Phase 2)** depends on Setup and **blocks every story**.
- **US6 (Phase 3)** and **US1 (Phase 4)** both start after Foundational. US1 relies only on seeded reference data (T037), not on the US6 admin screens, so the two can run in parallel.
- **US2 (Phase 5)** depends on US1 (it needs tickets).
- **US3 (Phase 6)** depends on US2, because the transitions module (T095) and the guarded update (T096) arrive there.
- **US4 (Phase 7)** depends on US3, because it needs Resolved tickets.
- **US5 (Phase 8)** depends on the hook points in US1–US4. Its tests can be written as soon as US1 lands. T066 (import emails) and T060 (reassignment alerts) gain email delivery when T123 and T124 land.
- **US7 (Phase 9)** depends only on Foundational (T029) for writing, but the T130 coverage test needs US1–US6 actions to exist.
- **US8 (Phase 10)** depends on T099 (the list query builder, in US2).
- **Hardening (Phase 11)** depends on all the P1 stories.
- **P2 (Phases 12–14)** follow P1. US9, US10 and US11 are independent of each other; US10 reports pick up SLA figures once US9 exists.
- **P3 (Phases 15–16)** follow, independently.

### Design gates

T049, T092, T117, T128, T133, T148, T156, T161, T166 and T170 each block **only** the frontend tasks marked "depends on" them. Backend work goes ahead.

### Within each story

Tests come first and must fail. Then models and migration → domain (pure) → repository → service → controller → frontend → E2E.

### Story completion order (P1)

```
Setup → Foundational ─┬─► US6 (admin & identity) ────────────────────────┐
                      └─► US1 (intake) → US2 (triage) → US3 (work) → US4 ─┼─► US5 (notifications)
                                              └──► US8 (dashboards)       ├─► US7 (audit viewer)
                                                                          └─► Hardening → P1 release
```

## Parallel Opportunities

- **Setup:** T003–T010 run in parallel after T001 and T002.
- **Foundational:** the shared contracts T011–T016 run in parallel. T021, T022, T029, T030, T031 and T038 run in parallel once T018 and T019 are done. The frontend platform T039–T048 runs alongside the backend platform.
- **US6 and US1** run in parallel on separate teams after Foundational.
- Inside each story, every task marked [P] is a test file or a separate model or schema file.

### Parallel example: User Story 1

```text
Task: "T074 Unit tests for reference number format and Manila-year rollover"
Task: "T075 Unit tests for file sniffing"
Task: "T076 Unit tests for ticket visibility predicate"
Task: "T077 API tests for /attachments"
Task: "T078 API tests for POST /tickets, /tickets/mine, /tickets/:ref"
# then, in parallel:
Task: "T079 Ticket/TicketEvent/Message/Attachment models + migration 0003"
Task: "T080 Shared ticket schemas"
Task: "T089 Frontend FileUpload component"
```

### Parallel example: User Story 6

```text
Task: "T050 office hierarchy unit tests"   Task: "T055 TOTP RFC vectors"
Task: "T051–T054, T056 API test suites"    Task: "T057 catalog/identity models"   Task: "T061 shared admin schemas"
```

## Implementation Strategy

### MVP first

1. Phase 1 Setup, then Phase 2 Foundational (which includes sign-in for seeded users).
2. Phase 4 **US1 Intake**. **Stop and validate** with quickstart V1–V3, then demo it to the PO. This is the smallest usable increment.
3. Then US2 → US3 → US4, which close the resolution loop, and US5 (notifications).
4. US6 runs in parallel from step 2 so administrators can load real offices and personnel before rollout.
5. US7 and US8, then Hardening, give the P1 release candidate.

### Incremental delivery

Each phase ends at a checkpoint that maps to quickstart scenarios. P2 and P3 stories each start with their design gate, and P2 SLA needs the agreed target values.

## Notes

- Every task cites its FR, US or research item. `DM:Entity.field` citations point to the canonical constraints in data-model.md, which tasks do not restate.
- Commit after each task or logical group, using Conventional Commits, on feature branches only.
- No file over about 300 lines (§III). Split services by action group if needed.
- New dependencies not in research R-04 (an XLSX writer for T159, a Markdown sanitiser for T172) need PO approval before they are added.
