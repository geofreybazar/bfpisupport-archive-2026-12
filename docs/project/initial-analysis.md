# BFP iSUPPORT — Initial Project Analysis

| | |
|---|---|
| **Status** | Reviewed. PO approved the spec, lifecycle (§5), UI/UX direction (§8) and release priorities (§3) on 2026-11-23 |
| **Date** | 2026-11-23 |
| **Phase** | Project initiation (before `/speckit-plan`) |
| **Related** | [Constitution](../../.specify/memory/constitution.md) · [Product specification](../../specs/001-isupport-core/spec.md) |

This document records the initial analysis behind the constitution and the first product specification. It covers business context, roles, modules, the workflow proposal, gaps, privacy and operational concerns, and the proposed UI/UX direction. Content marked **[PROPOSAL]** needs PO approval. Content marked **[OPEN]** is unresolved.

---

## 1. Product vision

**BFP iSUPPORT** (Integrated Support and Problem Resolution System) is the single channel through which BFP personnel raise any concern about the Bureau's information systems and digital services, and through which ICT support teams receive, track, resolve and report on those concerns.

**Problem today [ASSUMPTION, to confirm]:** concerns arrive through scattered channels (phone, chat groups, email, walk-ins). There is no reference number, no owner, no history and no metrics. Issues get lost, the same issue is fixed repeatedly, and management cannot see workload or recurring problems.

### Business objectives
| # | Objective | Indicative measure (targets [OPEN]) |
|---|---|---|
| BO-1 | Transparency: every concern is traceable from submission to closure | 100% of concerns have a reference number and full history |
| BO-2 | Accountability: every open concern has a named owner | 0 open tickets without an assignee older than *X* hours |
| BO-3 | Faster response and resolution | Median first-response and resolution time, against SLA targets |
| BO-4 | Better systems: recurring issues and enhancement requests feed system improvement | Monthly trend report per system |
| BO-5 | Data-driven ICT management | Workload and performance reports available on demand |

---

## 2. Users and roles **[APPROVED 2026-11-23]**

| Role | Who | Main responsibilities | Interface needs |
|---|---|---|---|
| **Requester** | Any authorised BFP personnel | Submit concerns, reply to questions, track progress, confirm resolution or reopen | Very simple, guided form; clear status; works on mobile |
| **Triage Officer** (Helpdesk) | ICT helpdesk staff | Review new tickets, classify, set priority, assign to a team or person, reject or merge duplicates | Fast queue view, bulk actions, keyboard-friendly |
| **Support Agent** | Member of a technical team | Work assigned tickets, communicate with the requester, record actions and resolution | Personal queue, due dates, conversation with public/internal toggle |
| **Team Lead** | Head of a support team | Manage the team queue, reassign, handle escalations, monitor team SLA | Team workload board, SLA alerts |
| **System Owner** | Office accountable for a given information system | Decide on feature and enhancement requests for their system; view that system's tickets | Per-system view, decision actions (approve, defer, decline) |
| **Administrator** | ICT administrators | Manage users, roles, offices, teams, the system catalog, categories and settings | Admin CRUD screens, audit viewer |
| **Management / Auditor** | Command group, internal audit, DPO | Read-only dashboards, reports and audit trail | Dashboards, exportable reports |

- One person can hold several roles. For example, an agent is also a requester for their own concerns.
- Roles are **scoped by office**, following the BFP hierarchy NHQ → Regional Office → District/Provincial Office → City/Municipal Fire Station. The same pattern is used in FIIS and the Running Card System.
- **[OPEN]** Do regional ICT units handle their own region's tickets, or does NHQ ICT handle everything? This decides how triage and routing are scoped.

---

## 3. System modules **[APPROVED 2026-11-23]**

| Module | Purpose | Release |
|---|---|---|
| Identity & Access | Login, sessions, password policy, account lockout, RBAC, office scoping | P1 |
| Organization | Offices (hierarchy), units, personnel profile | P1 |
| Support Teams | Teams, membership, team leads | P1 |
| System Catalog | Information systems or services that tickets can be raised against, each with an owner office and a default support team | P1 (simple list); P3 (full inventory) |
| Tickets | Create, classify, reference number, attachments, list and search | P1 |
| Workflow & Assignment | Status lifecycle, assignment, reassignment, escalation, priority | P1 |
| Conversation | User-visible replies and internal notes; full communication history | P1 |
| Notifications | In-app and email notifications on relevant events, with user preferences | P1 (in-app and email); P2 (preferences) |
| Audit Trail | Who did what and when, for security-relevant and administrative actions | P1 |
| Dashboards | Per-role landing dashboards | P1 (basic) |
| SLA & Escalation | Response and resolution targets per priority, breach detection, automatic escalation | P2 |
| Reports & Analytics | Volume, classification, response and resolution times, workload, recurring issues; export | P2 |
| Feedback | Requester satisfaction rating on closure | P3 |
| Knowledge Base / FAQ | Published answers to common issues; suggested articles while submitting | P3 |
| Settings | Categories, priorities, SLA targets, auto-close days, email templates | P1 (basic) |

**Dependencies:**
- Organization, Teams and the System Catalog must exist before Tickets.
- Tickets must exist before Workflow, Conversation and Notifications.
- SLA depends on Workflow timestamps.
- Reports depend on all of the above.

---

## 4. Ticket classification

The brief lists eight classifications. **[PROPOSAL]** Keep them as a configurable **Category** list, seeded with:

1. Complaint
2. Technical Issue
3. System Bug / Error
4. Feature Request
5. System Enhancement Recommendation
6. Suggestion
7. General Inquiry
8. Other Concern

**Observation:** these mix two dimensions. One is the *nature* of the concern (problem, request, inquiry). The other is *how it is handled*: incidents need fixing, while requests need a decision by the System Owner. **[PROPOSAL]** Each category is mapped to a handling type:

- **Incident type:** Technical Issue, System Bug / Error, Complaint (about a system).
- **Request type:** Feature Request, Enhancement Recommendation, Suggestion. These may end in *Approved for development / Deferred / Declined* rather than "fixed".
- **Inquiry type:** General Inquiry, Other Concern.

**[OPEN]** "Complaint" may include complaints about *personnel conduct* or service quality, not just systems. That type of content needs stricter confidentiality and may belong to a different BFP channel (administrative or disciplinary). The recommended treatment is to limit iSUPPORT complaints to complaints about ICT services and systems.

---

## 5. Ticket lifecycle **[APPROVED 2026-11-23]**

```
                  ┌──────────── Rejected (reason required; terminal)
                  │
Submitted ──► Assigned ──► In Progress ◄──► Pending User Response
                               │                    │ (auto-close after N days of no reply)
                               ▼                    ▼
                           Resolved ──────────► Closed (terminal)
                               │   (auto-close after N days, or requester confirms)
                               └──► reopened by requester within N days ──► In Progress
```

| Status | Meaning | Who moves it here |
|---|---|---|
| **Submitted** | Received, not yet triaged | Requester (on submit) |
| **Assigned** | Has a team and/or assignee, work not started | Triage Officer, Team Lead |
| **In Progress** | Being worked on | Assignee (or automatically on first agent action) |
| **Pending User Response** | Waiting for information from the requester; the SLA clock is paused | Assignee |
| **Resolved** | Solution delivered; awaiting confirmation | Assignee |
| **Closed** | Final; read-only except for audit | Requester confirms, or system auto-close |
| **Rejected** | Not actionable: duplicate (linked), out of scope, insufficient information, spam | Triage Officer, Team Lead |

**Statuses from the brief that are not recommended, with reasons:**
- **Acknowledged:** this is better as a *first-response timestamp* (an SLA metric) and an automatic "received" notification. A status that is always set immediately after Submitted adds a click and no information.
- **Under Review:** this is the same as "Submitted, being triaged". Triage is short-lived, and the triage queue already shows it.
- **Reopened:** this is better as an *event* that returns the ticket to In Progress and increments a reopen counter. That keeps a single "active" status and makes reopen rates reportable.

**Cross-cutting rules:**
- Every transition is checked against role and scope on the server. It is recorded in ticket history with the actor, timestamp, old and new status, and any remark.
- **Escalation** is not a status. It is an action (raise priority and/or move to a higher-tier team or Team Lead) recorded in history.
- **Request-type tickets** (feature or enhancement) use the same statuses. Their *resolution* records the System Owner's decision (Approved / Deferred / Declined) and a rationale. **[OPEN]** Should approved requests be tracked further (for example, linked to a development backlog)?

---

## 6. Gaps and missing business requirements **[OPEN]**

These need PO input. The most impactful are taken into `/speckit-clarify`.

**Resolved on 2026-11-23** (recorded in the spec's Clarifications section):

| Item | Decision |
|---|---|
| #1 Who may submit / accounts | All BFP personnel. Accounts are created by admins individually or by bulk import, with no self-registration (FR-064). |
| #3 SSO | Standalone accounts for release 1, with SSO-ready identity design (FR-068). |
| #2 Scale | About 35k accounts, 500 concurrent users, 5k tickets a month (NFR-003/004). |
| #4/#5 Routing | Auto-route to the affected system's default team, with Triage Officers monitoring and correcting (FR-023). |
| #8 (partly) SLA clock | Office hours Mon–Fri 08:00–17:00 PHT excluding holidays; Critical counts 24/7 (FR-070). The target values are still open. |
| #9 Complaint scope | ICT systems and support service only; no anonymity (FR-003). |
| #10 Visibility | Requester only, plus support and management roles in scope (FR-069). |
| #14 Email | An SMTP relay is expected; self-service reset by email plus admin reset fallback (FR-065a). |
| #16 (partly) Exposure | Internet-facing over HTTPS, hardened (NFR-002, FR-065b). The hosting location is still open. |

**Still open:** #6, #7, #8 (target values), #11 (final limits), #12, #13, #15, #16 (hosting location),
#17, #18, #19, #20.

**Users and access**
1. Who may submit: all ~30k+ BFP personnel, or only users of particular systems? How are accounts created: admin-created, bulk import, or self-registration with approval?
2. Expected user count, concurrent users and monthly ticket volume (for sizing and SLA staffing).
3. SSO or a shared BFP directory with other systems such as FIIS. *Decided for now: standalone accounts, with the design leaving room to add SSO later.*

**Routing and handling**
4. Support structure: central NHQ ICT, regional ICT units, per-system technical teams, or tiers (L1 helpdesk → L2 technical → L3 developer or vendor)?
5. Auto-routing by affected system (via the System Catalog default team) vs manual triage of everything.
6. Can external vendors or contractors who maintain some systems be given agent access?

**Priority and SLA**
7. Priority model: a simple Low / Medium / High / Critical scale, or derived from impact × urgency? Who may set it (requester suggests, triage confirms)?
8. SLA targets per priority (first response and resolution). Business hours vs 24/7, the Philippine holiday calendar, and whether the clock pauses during Pending User Response.

**Content and confidentiality**
9. Scope of "Complaint" (see §4). Anonymous submissions allowed?
10. Can requesters see other people's tickets about the same system, to reduce duplicates, or only their own?
11. Attachment types, maximum size, number per ticket, malware scanning.

**Records and retention**
12. Retention period for tickets and attachments, and the disposal procedure (National Archives RDS for BFP; NPC guidance).
13. Is the audit trail itself subject to a retention period?

**Notifications and integrations**
14. Email infrastructure available: BFP mail server / SMTP relay, a government email service, or none? SMS needed?
15. Should existing BFP systems link to iSUPPORT with the affected system pre-filled ("Report an issue" deep link)?

**Operations**
16. Hosting: on-premises NHQ data centre, a government cloud, or the VPS model used by the Running Card System? Intranet-only or internet-facing? This affects authentication hardening and the attachment-scanning approach.
17. Language: English only, or English and Filipino?
18. Satisfaction survey on closure: wanted?
19. Knowledge base / FAQ: who authors content, and is it in scope for release 1?
20. Reporting: required official report formats (for example, monthly ICT performance reports to the command group)?

---

## 7. Security, privacy and operational considerations

**Data Privacy Act of 2012 (RA 10173) and NPC issuances**
- iSUPPORT processes **personal information**: names, ranks, offices, contact details, and free-text descriptions that may mention other people. **Attachments, especially screenshots of other BFP systems, may contain personal or sensitive personal information** belonging to the public or to personnel (for example, investigation subjects, medical records).
- Expected compliance steps:
  - a Privacy Impact Assessment before go-live
  - registration and notification with the BFP Data Protection Officer
  - a privacy notice shown at submission
  - data minimisation (collect only what's needed)
  - role-based access to attachments
  - retention and disposal rules
  - breach-management procedures
- The applicable NPC circulars (security of personal data, breach management, government agency obligations) are **to be confirmed with the BFP DPO**. They are not assumed here.
- **[PROPOSAL]** The submission form includes a short notice: "Do not include passwords. Redact personal data in screenshots where possible." Attachments are visible only to the requester, the assigned team and authorised roles.

**Security baseline** (detailed in the constitution)
- Authentication:
  - strong password policy
  - forced change of the initial password
  - lockout after repeated failures
  - httpOnly cookie sessions with short-lived access tokens and rotating refresh tokens
- Authorization and data protection:
  - deny-by-default authorization on every API route
  - office-scoped visibility (out-of-scope records return 404)
  - server-side validation on every input
  - output encoding (XSS), parameterised queries (SQL injection), CSRF protection for cookie auth
- Attachments:
  - stored outside the web root under random keys
  - type and size allow-list, content-type sniffing
  - served only through an authorised download endpoint
  - malware scanning **[OPEN: tooling depends on hosting]**
- Audit trail of authentication events, administrative changes, ticket workflow actions and attachment downloads. No secrets or passwords are ever logged.

**Operational**
- Backups must include the database **and** the attachment store.
- Email sending must be asynchronous (queued and retried) so a mail outage never blocks ticket work.
- Auto-close and SLA checks run as scheduled background jobs.
- Long-term maintainability by BFP ICT staff: one stack shared with other BFP systems (see constitution).

---

## 8. UI/UX direction **[APPROVED 2026-11-23; detailed in [docs/ux/](../ux/README.md)]**

### 8.1 Visual identity
- **Character:** professional, calm, trustworthy government enterprise tool. No decorative gradients and no gratuitous animation.
- **Colour:**
  - **Primary:** deep navy, used for the app chrome, primary actions and links.
  - **BFP red:** used *only* as a brand accent (logo area, thin header rule). Red is reserved for error, critical and destructive meanings everywhere else, so it shouldn't double as the brand colour.
  - **Accent:** BFP gold, used sparingly (focus highlights, brand details), never for text on white because of contrast.
  - **Neutrals:** a cool grey scale for surfaces, borders and secondary text.
  - **Semantic:** success (green), warning (amber), danger (red), info (blue). Each always comes with an icon and/or text label, so meaning never relies on colour alone (WCAG 1.4.1).
  - All text and background pairs must meet WCAG 2.2 AA contrast (4.5:1 for body text, 3:1 for large text and UI components).
- **Typography:** *Public Sans*, an open-source typeface designed for government interfaces with good legibility, plus a system-font fallback. A modest type scale (for example, 12 / 14 / 16 / 18 / 20 / 24 / 30). Base size 14–16 px for dense data screens.
- **Spacing and shape:** 4 px base grid (4, 8, 12, 16, 24, 32, 48). Small border radius (6–8 px). Minimal elevation: borders before shadows, with shadows only for overlays.
- **Theme:** light theme first. Design tokens are structured so a dark theme can be added later without rework.

### 8.2 Information architecture and navigation
A single application shell with **role-based navigation**; menu items appear only when the user's role allows them.

| Area | Requester | Agent / Team Lead | Triage | Admin | Management |
|---|---|---|---|---|---|
| Dashboard | ✓ | ✓ | ✓ | ✓ | ✓ |
| My Tickets / New Ticket | ✓ | ✓ | ✓ | ✓ | ✓ |
| Work Queue (assigned to me / my team) | | ✓ | ✓ | | |
| Triage Queue (unassigned) | | Team Lead | ✓ | | |
| All Tickets (scoped search) | | ✓ | ✓ | ✓ | ✓ (read) |
| Reports | | Team Lead | | ✓ | ✓ |
| Administration (users, offices, teams, systems, categories, settings) | | | | ✓ | |
| Audit Log | | | | ✓ | ✓ (auditor) |
| Notifications, Profile, Help | ✓ | ✓ | ✓ | ✓ | ✓ |

- **Desktop:** a left sidebar with grouped navigation and a top bar with global search (by reference number), the notifications bell and the user menu.
- **Tablet:** the sidebar collapses to icons with tooltips and accessible labels.
- **Mobile:** the sidebar becomes a slide-in drawer. Requester-critical flows (new ticket, my tickets, reply) are designed mobile-first.
- Requesters who hold no other role see a reduced navigation (Dashboard, My Tickets, New Ticket, Notifications, Help), so the tool feels simple to the largest user group.

### 8.3 Dashboards by role
| Role | Dashboard content |
|---|---|
| Requester | "Needs your response" (tickets in Pending User Response) first; then open tickets with status; a recently resolved list with Confirm / Reopen actions; a big "New Ticket" button |
| Support Agent | My queue counts by status; due soon and overdue; recently updated tickets; my resolved this week |
| Team Lead | Team workload per member; unassigned team tickets; SLA at-risk and breached; aging chart |
| Triage Officer | Untriaged count and oldest waiting; today's intake by category and system |
| Admin / Management | Volume trend; open vs closed; median first-response and resolution time; top systems and categories (recurring issues); breaches by team |

### 8.4 Primary screens and workflows
1. Login, forced password change, forgot or reset password (flow to be decided with the hosting and email answers).
2. Dashboard (per role).
3. **New Ticket:** a single-page form with progressive disclosure. Fields: category, affected system, subject, description with guidance prompts ("what did you expect / what happened / steps"), attachments, and a privacy notice. Review, submit, then a confirmation showing the reference number.
4. **Ticket list:** a data table with search, filters (status, category, system, priority, team, assignee, date), saved filters, server-side pagination, and a responsive card view on mobile.
5. **Ticket detail:**
   - header: reference number, subject, status and priority badges, available actions
   - main column: description, then a chronological **activity timeline** mixing replies, internal notes (visually distinct and labelled "Internal"), status changes and attachments
   - composer with a *Public reply / Internal note* toggle
   - side panel: requester, office, system, category, team, assignee, SLA due times, related or duplicate tickets
6. Triage queue (bulk classify, prioritise and assign).
7. Reports (filters, charts with table equivalents, CSV/PDF export).
8. Administration: users, offices (tree), teams, system catalog, categories, settings.
9. Notifications centre.
10. Audit log viewer (filter by actor, entity, action, date).

### 8.5 Reusable components to establish before feature screens
| Group | Components |
|---|---|
| Layout | AppShell (sidebar, top bar, drawer), PageHeader (title, breadcrumbs, actions), Section/Card |
| Data display | DataTable (server pagination, sort, filter, empty/loading/error states, mobile card fallback), FilterBar, SearchInput, Pagination, StatCard, Chart wrappers (with accessible table fallback) |
| Status | StatusBadge, PriorityBadge, SLAIndicator. Each always carries an icon or text and has one central status → token mapping |
| Ticket-specific | ActivityTimeline, CommentComposer (public/internal), AttachmentList, FileUpload (drag-drop + button, progress, validation) |
| Forms | FormField (label, hint, error, required marker), Select/Combobox, DatePicker, form-level error summary |
| Overlays | Dialog, ConfirmDialog (destructive variant), Drawer/Sheet |
| Feedback | Toast, inline Alert, EmptyState, ErrorState, Skeleton/loading, offline/session-expired banner |
| Access | RoleGate / permission-aware rendering (UI convenience only; the server enforces) |

These are built on **shadcn/ui** primitives with project design tokens (the house stack), so accessibility behaviour (focus management, ARIA) comes from tested primitives.

### 8.6 Proposed UI/UX design phase (for after this initiation session)
Spec Kit has no dedicated UI/UX command. **[PROPOSAL]** Run it as a documented phase between `/speckit-clarify` and `/speckit-plan`. Its outputs go in `docs/ux/`:

- design tokens and a design system spec
- user journeys per role
- the IA and navigation map
- wireframes for the major modules
- an interactive high-fidelity prototype for the key flows (New Ticket, Ticket Detail, Work Queue, Requester Dashboard)
- PO sign-off

The plan phase then references these as inputs.

---

## 9. Recommended next steps
1. PO reviews this analysis, the constitution and the specification.
2. PO answers the remaining open questions in §6 (the most critical are routing structure, SLA targets, hosting and email, and complaint scope).
3. UI/UX design phase (§8.6), then PO approval.
4. `/speckit-plan`, then `/speckit-checklist`, then `/speckit-tasks`, then `/speckit-analyze`, then `/speckit-implement`, then `/speckit-converge`.
