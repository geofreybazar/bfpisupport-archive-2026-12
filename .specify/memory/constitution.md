<!--
Sync Impact Report
- Version change: (template, unversioned) → 1.0.0
- Principles defined (all new):
  I. Specification-First & Traceability
  II. Security & Privacy by Design (NON-NEGOTIABLE)
  III. Modular Monolith with Clear Layers
  IV. Strict Typing & Validation at Every Boundary
  V. Test Discipline (NON-NEGOTIABLE for authorization)
  VI. UX Consistency & Accessibility as Acceptance Criteria
  VII. Simplicity & Dependency Discipline
  VIII. Living Documentation
- Added sections: Technology Baseline & Engineering Standards; Development Workflow & Quality Gates;
  Governance
- Removed sections: none
- Templates: plan/spec/tasks templates read this file at runtime; no template edits required.
- Deferred TODOs:
  - Exact NPC circulars applicable to BFP to be confirmed with the BFP Data Protection Officer.
  - Hosting/deployment target (affects malware-scanning and email tooling) is an open requirement.
-->

# BFP iSUPPORT Constitution

BFP iSUPPORT (Integrated Support and Problem Resolution System) is the Bureau of Fire Protection's
central channel for concerns about its information systems. This constitution sets out the
non-negotiable rules for how it is specified, built, verified and changed.

## Core Principles

### I. Specification-First & Traceability

- No functionality is implemented without an approved specification. The Spec Kit sequence is
  constitution → specify → clarify → plan → checklist → tasks → analyze → implement → converge.
  Phases MUST NOT be skipped.
- Every functional requirement (`FR-xxx`) and non-functional requirement (`NFR-xxx`) MUST trace to
  a business requirement. Every task MUST trace to a requirement, and every requirement MUST be
  covered by at least one test or an explicit, documented manual verification.
- Unknowns MUST be marked `[NEEDS CLARIFICATION]` and assumptions `[ASSUMPTION]`. Requirements
  MUST NOT be invented to fill gaps.
- An approved business requirement MUST NOT be changed silently. Changes go back to the Product
  Owner (PO) and the spec is updated first.

*Rationale:* this is a government system that is audited and maintained over many years. Every
behaviour must be explainable by an approved decision.

### II. Security & Privacy by Design (NON-NEGOTIABLE)

- **Data Privacy Act of 2012 (RA 10173) and applicable NPC issuances apply.** The system MUST
  practise data minimisation, purpose limitation and proportional access. A Privacy Impact
  Assessment and DPO review MUST happen before production go-live.
- **Deny by default.** Every API route MUST declare its authorization requirement explicitly;
  routes without one MUST fail to register or fail tests. Authorization is enforced on the
  server. UI hiding is a convenience only.
- **Scoped visibility.** Access to tickets, attachments and reports MUST respect role and office
  scope. Out-of-scope records MUST return 404, not 403, so their existence is not revealed.
- **Authentication:**
  - passwords are hashed with a modern adaptive algorithm (argon2id or bcrypt)
  - users must change the initial password
  - accounts lock out after repeated failures
  - short-lived access tokens with rotating refresh tokens, held in httpOnly, Secure, SameSite
    cookies
  - CSRF protection on state-changing requests
- **Input and output:**
  - all input is validated on the server, whatever the client does
  - database access only through parameterised queries or the ORM, with no string-built SQL
  - user content is output-encoded or sanitised to prevent XSS
  - security headers are set
- **Attachments:**
  - allow-listed types and sizes, verified by content and not only by extension
  - stored outside the web root under random keys
  - served only through an authorised endpoint
  - every download is audited
  - malware scanning is required before production; the tool depends on the hosting decision
- **Audit trail.** Authentication events, administrative changes, ticket workflow actions and
  attachment downloads MUST be recorded with actor, timestamp, action and target. The record
  MUST be written in the same transaction as the change. Audit records are append-only.
- **Secrets and personal data never go into logs, error responses, git or client bundles.** Only
  `.env.example` with placeholders is committed.

*Rationale:* tickets and screenshots can hold personal and sensitive data from other BFP systems,
so a leak here would be a breach in every system it shows.

### III. Modular Monolith with Clear Layers

- The backend is a **modular monolith**: one deployable unit organised into domain modules (for
  example identity, organization, catalog, tickets, workflow, notifications, reporting, audit).
  Microservices MUST NOT be introduced without a PO-approved ADR showing the need.
- Each module follows **controller → service → repository**:
  - controllers handle HTTP only: parsing, auth decorators, response shaping
  - services hold business rules and record-level authorization
  - repositories are the only layer that touches the database
- Modules interact through exported services and interfaces, never through another module's
  repository or tables. Domain rules (for example ticket status transitions) live in one place,
  are pure where practical, and are unit-tested.
- Side effects that must not block a user action (email, scheduled auto-close, SLA checks) run
  asynchronously after commit, with retry. A failed notification MUST NOT roll back or fail the
  business action.
- Size limits: no file over ~300 lines and no component or service with more than one clear
  responsibility without a documented reason.

*Rationale:* this keeps the system small enough for BFP ICT to run and maintain, while module
boundaries leave room to grow across offices.

### IV. Strict Typing & Validation at Every Boundary

- TypeScript runs in `strict` mode in every package. `any` is forbidden unless justified in a
  comment, and type assertions are used only at verified boundaries.
- **Zod is the single validation library.** Request bodies, queries and params, environment
  variables and form schemas are all Zod schemas. Rules shared by client and server live in one
  shared module so they cannot drift.
- Schemas are strict: unknown keys are rejected. Database writes list their fields explicitly and
  never spread raw request bodies into ORM calls.
- Errors use one consistent API error envelope with stable machine-readable codes. The client
  MUST NOT parse human-readable messages to decide behaviour.

### V. Test Discipline (NON-NEGOTIABLE for authorization)

- **Unit tests** for domain rules: the status-transition matrix, priority and SLA calculations,
  reference-number generation, permission maps.
- **Integration and API tests** against a real PostgreSQL test database, which MUST be a
  dedicated `_test` database and never a shared or production one. Every route MUST have tests
  for an allowed role, a denied role and an out-of-scope record (404).
- **End-to-end tests** (Playwright) for critical workflows: submit ticket → triage/assign → work
  → resolve → confirm/close or reopen; login/lockout; attachment upload and download permissions.
- A bug fix includes a regression test that fails before the fix.
- Nobody claims work is complete without running lint, typecheck, tests and build and showing
  the results.

### VI. UX Consistency & Accessibility as Acceptance Criteria

- One design system with central design tokens (colour, type, spacing, radius, elevation) and a
  shared component library. Modules MUST NOT invent their own styles or duplicate components.
- Ticket status and priority have a **single central mapping** to badge style, icon and label,
  used everywhere.
- **WCAG 2.2 Level AA:**
  - sufficient contrast
  - full keyboard operability with visible focus
  - labelled form controls
  - accessible names on interactive elements
  - status and errors never conveyed by colour alone
- Every data-driven view MUST implement **loading, empty, error and success** states. Destructive
  or irreversible actions require confirmation.
- Responsive from mobile to desktop with no horizontal page overflow. Desktop is the primary
  target for staff screens; requester flows MUST work fully on mobile.
- Frontend implementation of a feature MUST NOT start before its UI/UX design (journeys,
  wireframes and, where appropriate, prototypes) is approved by the PO. UI/UX checks are part of
  every feature's acceptance criteria and implementation checklist.

### VII. Simplicity & Dependency Discipline

- Prefer the simplest design that meets the approved requirements (YAGNI). A technically possible
  feature is not a required one.
- A new dependency needs a written reason (need, maintenance health, licence, security) and
  approval when it is significant. Versions are **pinned exactly** and the lockfile is committed.
- Platform and first-party framework capabilities come before third-party libraries. Deliberate
  shortcuts are marked in code as `shortcut: <limit>, <when to upgrade>`.
- Comments explain *why*, not *what*. Names are clear and consistent; abbreviations are avoided
  unless they are BFP domain terms.

### VIII. Living Documentation

- Documentation MUST match the implementation. A change to behaviour, schema, API or architecture
  updates the relevant spec or doc in the same change.
- Significant technical decisions are recorded as ADRs in `docs/adr/`.
- Docs MUST clearly separate *planned* from *implemented*. Every document must have a purpose;
  documentation for its own sake is not wanted.

## Technology Baseline & Engineering Standards

The baseline stack is the **BFP house stack** shared with FIIS and the Running Card System, so
that one ICT team can maintain all of them. A deviation needs an approved ADR. Exact versions are
fixed in `/speckit-plan`.

- **Backend:** Node.js 24 LTS, NestJS (ESM), Prisma ORM, PostgreSQL, Zod
  (`StandardSchemaValidationPipe`), Vitest.
- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS v4, shadcn/ui primitives,
  TanStack Query for server state, React Router.
- **E2E:** Playwright.
- **Conventions:**
  - ESM with `.js` relative-import suffixes in the backend
  - Prettier formatting
  - lint enforced in CI
  - Conventional Commits
  - feature branches, with no direct commits to `main`
- **Data:**
  - timestamps stored as `timestamptz` in UTC and displayed in Asia/Manila
  - soft delete for users, offices and catalog entries that history refers to
  - indexes for every list or filter query path
  - server-side pagination for all lists
  - migrations follow expand → migrate → contract, and destructive migrations need approval
- **Office hierarchy:** NHQ → Regional Office → District/Provincial Office → City/Municipal Fire
  Station is the organisational backbone for scoping.
- **Identity:** standalone accounts in release 1. Identity code MUST sit behind an interface so
  SSO or a shared BFP directory can be added later without rewriting authorization.

## Development Workflow & Quality Gates

1. Each feature runs requirement analysis → spec → clarification → (UI/UX design for UI features)
   → plan → checklist → tasks → analyze → implement → converge.
2. Quality gates before a feature is called done:
   - lint, typecheck, unit, integration and e2e tests, and build all pass
   - authorization tests exist for every new route
   - UI states and accessibility have been checked
   - docs are updated
   - the security checklist has been reviewed
3. Changes reach `main` only through review; merging needs PO approval where scope is affected.
4. Known gaps and open security items are tracked in `docs/` and never hidden.

## Governance

- This constitution overrides other practices. Where a plan or task conflicts with it, the
  constitution wins until it is formally amended.
- **Amendments** need a written proposal (the problem, options, recommendation, impact), PO
  approval and an update to dependent docs. Each amendment updates the version and the
  Last Amended date.
- **Versioning (SemVer):**
  - MAJOR: a principle is removed or redefined incompatibly
  - MINOR: a principle or section is added or materially expanded
  - PATCH: clarifications only
- **Compliance review:** `/speckit-plan` must pass a Constitution Check, `/speckit-analyze` checks
  artifacts against this document, and code reviews verify principles II–VI.
- Major business or architectural decisions are presented to the PO with options, trade-offs and
  a recommendation, and they wait for approval.

**Version**: 1.0.0 | **Ratified**: 2026-11-23 | **Last Amended**: 2026-11-23
