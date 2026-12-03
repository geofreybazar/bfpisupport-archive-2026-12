# Feature Specification: BFP iSUPPORT Core Platform

**Feature Branch**: `001-isupport-core`

**Created**: 2026-11-23

**Status**: Approved by PO 2026-11-23; UX package approved 2026-11-25

**Input**: User description: "BFP iSUPPORT (Integrated Support and Problem Resolution System): a centralized
ticketing and concerns management platform for BFP personnel to submit, and for ICT support personnel to
review, assign, track and resolve, complaints, technical issues, bugs, feature and enhancement requests,
suggestions, inquiries and other concerns about the Bureau's information systems, with notifications,
dashboards, reporting, RBAC and organizational office management." (Project brief §1–§2, sections A–F.)

**Related**: [Initial analysis](../../docs/project/initial-analysis.md) · [Constitution](../../.specify/memory/constitution.md)

**Traceability key**: each requirement cites its source in the brief: **BR-A** Concern & Ticket Management,
**BR-B** Assignment & Management, **BR-C** Status & Workflow, **BR-D** Communication & Notifications,
**BR-E** Dashboards & Reporting, **BR-F** User & Access Management, **BR-G** additional requirements the
brief asked us to evaluate (SLA, audit, knowledge base, FAQ, inventory), **BR-SEC** brief §3 Security,
**BR-UX** brief §3 UI/UX.

## Roles (used throughout)

| Role | Summary |
|---|---|
| Requester | Any authorised BFP personnel who raises a concern |
| Triage Officer | Helpdesk staff who review, classify, prioritise and assign incoming tickets |
| Support Agent | Member of a support team who works on assigned tickets |
| Team Lead | Heads a support team; manages its queue, reassignments and escalations |
| System Owner | Office accountable for a given information system; decides on requests about it |
| Administrator | Manages users, roles, offices, teams, the system catalog, categories and settings |
| Management / Auditor | Read-only access to dashboards, reports and (for auditors) the audit trail |

A user may hold several roles. Role permissions apply within the user's **office scope** (see FR-052).

## Clarifications

### Session 2026-11-23 (during /speckit-specify)

- Q: What does the "Complaint" category cover? → A: Only ICT systems and ICT support service. Personnel
  conduct complaints are referred to existing BFP channels, and there are no anonymous submissions. (FR-003)
- Q: How are incoming tickets routed? → A: Automatically to the affected system's default support team,
  with Triage Officers monitoring and correcting. (FR-023)
- Q: Who can use iSUPPORT, and how are accounts created? → A: All BFP personnel. Accounts are created by
  Administrators, individually or by bulk import, with no self-registration. (FR-064)

### Session 2026-11-23 (/speckit-clarify)

- Q: Besides the requester and assigned support staff, who else can view a requester's ticket? → A: The
  requester only, plus support and management roles within their scope. There is no office-supervisor or
  peer visibility. (FR-069)
- Q: From where can users reach iSUPPORT? → A: From the internet over HTTPS, with hardened security.
  (NFR-002, FR-065b, Assumptions)
- Q: What scale should release 1 be designed and load-tested for? → A: Nationwide, medium: about 35,000
  accounts, 500 concurrent users and 5,000 tickets a month. (NFR-003, NFR-004)
- Q: Does BFP have an email sending service iSUPPORT can use? → A: An SMTP relay is expected. Self-service
  password reset goes by email, and administrators can always reset a password. (FR-065a, Assumptions)
- Q: When should response and resolution deadlines count time? → A: Office hours (Mon–Fri 08:00–17:00
  PHT), excluding a configurable holiday calendar. Critical tickets count 24/7. (FR-070)

### Session 2026-12-01 (/speckit-analyze follow-up)

- Q: What is the minimum password policy? → A: At least 12 characters, no composition rules, rejected if
  on a common or breached password list or equal to the user's email (NIST SP 800-63B). (FR-065)
- Q: Are attachment limits per message or per ticket? → A: Both: 5 files per message and 20 per ticket,
  each configurable. (FR-005, Assumptions)
- Q: Who handles data-subject requests, the privacy notice wording and breach response? → A: BFP's Data
  Protection Officer, outside the app. (Assumptions)
- Q: Who performs the pre-release penetration test and accessibility review? → A: An independent third
  party for both. (NFR-002, SC-007) **Revised by PO 2026-12-03:** both are done in-house by BFP, with
  no outside team.
- Q: What must staff screens support on a phone? → A: Every action, with simpler layouts. (FR-081)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Submit a concern and track it (Priority: P1)

A BFP staff member has a problem with, or an idea for, one of the Bureau's information systems. They sign in,
choose the type of concern and the affected system, describe it, attach screenshots, and submit. They get a
reference number at once. From then on they can see the ticket's current status and full history, and reply
whenever support asks them something.

**Why this priority**: this is the system's reason to exist. Without intake there is nothing to manage.

**Independent Test**: a requester account submits a ticket with an attachment, receives a reference number,
finds the ticket in "My Tickets", and sees status and history entries. This works even before any support
workflow exists.

**Acceptance Scenarios**:

1. **Given** a signed-in requester, **When** they submit a concern with category, affected system, subject,
   description and an allowed attachment, **Then** the ticket is saved with status *Submitted*, a unique
   reference number is shown, and a "received" notification is sent to them.
2. **Given** a required field is missing or an attachment is too large or of a disallowed type, **When** the
   requester submits, **Then** submission is blocked and each problem is explained next to its field, with no
   data lost.
3. **Given** a requester with several tickets, **When** they open "My Tickets", **Then** they see only their
   own tickets, with status, last update and reference number, and can filter by status and search by
   reference number or subject.
4. **Given** any ticket the requester owns, **When** they open it, **Then** they see the description,
   attachments, every user-visible reply and every status change in time order, and **never** internal notes.

---

### User Story 2 - Triage and assign incoming tickets (Priority: P1)

A Triage Officer reviews the queue of new tickets, corrects the category or affected system if needed, sets
a priority, and assigns each ticket to a support team and optionally a specific agent. Tickets that are not
actionable (duplicates, out of scope, spam, insufficient information) are rejected with a reason.

**Why this priority**: assignment creates accountability (business objective BO-2). Without it tickets have
no owner.

**Independent Test**: with seeded tickets, a Triage Officer filters the untriaged queue, assigns one ticket
to a team or agent and rejects another as a duplicate linked to an existing ticket. Both changes appear in
ticket history, and the assignee and requester are notified.

**Acceptance Scenarios**:

1. **Given** tickets in *Submitted*, **When** the Triage Officer sets priority and assigns a team (and
   optionally an agent), **Then** the status becomes *Assigned*, the assignment and priority are recorded in
   history, and the assignee (or team) is notified.
2. **Given** a ticket that duplicates another, **When** the Triage Officer rejects it as *Duplicate* and
   links the original, **Then** the status becomes *Rejected*, the requester sees the reason and a reference
   to the original, and the original's history notes the link.
3. **Given** a user without a triage role, **When** they try to assign or reject a ticket by any means,
   **Then** the action is refused and the attempt does not change the ticket.
4. **Given** a ticket outside the Triage Officer's office scope, **When** they try to open it, **Then** it
   is reported as not found.

---

### User Story 3 - Work on a ticket and communicate (Priority: P1)

A Support Agent opens their queue, picks up an assigned ticket and starts work. They exchange messages with
the requester and record internal notes that only support staff can see. When they need information from
the requester they mark the ticket as waiting. When the issue is fixed they mark it resolved with a
resolution summary.

**Why this priority**: this is the core resolution loop (BO-1, BO-3).

**Independent Test**: an agent with an assigned ticket moves it to *In Progress*, posts a public reply and
an internal note, sets *Pending User Response*, the requester replies (which returns it to *In Progress*),
and the agent resolves it with a resolution summary. Visibility of each message is checked from both the
agent's and the requester's views.

**Acceptance Scenarios**:

1. **Given** a ticket assigned to the agent, **When** they start work, **Then** the status becomes
   *In Progress* and the first-response time is recorded if this is the first support action visible to the
   requester.
2. **Given** an agent writes a message, **When** they choose *Internal note*, **Then** the note is visibly
   marked internal and never appears to the requester in the interface, notifications or exports.
3. **Given** a ticket in *Pending User Response*, **When** the requester replies, **Then** the ticket
   returns to *In Progress* and the assignee is notified.
4. **Given** the agent resolves a ticket, **When** no resolution summary is entered, **Then** resolving is
   blocked. With a summary, the status becomes *Resolved* and the requester is notified with the summary.
5. **Given** a Team Lead, **When** they reassign or escalate a ticket, **Then** the new assignee or team and
   the reason are recorded in history and the new assignee is notified.

---

### User Story 4 - Confirm, close or reopen (Priority: P1)

After resolution the requester either confirms that the problem is solved, which closes the ticket, or
reopens it within a set period if the problem continues. Tickets that are not confirmed close automatically
after that period.

**Why this priority**: it completes the lifecycle and gives a reliable "resolved" signal for reporting.

**Independent Test**: resolve a ticket. As the requester, confirm one ticket and reopen another. Advance
time past the auto-close period for a third. Verify the statuses, history and reopen counter.

**Acceptance Scenarios**:

1. **Given** a *Resolved* ticket, **When** the requester confirms, **Then** the status becomes *Closed* and
   the ticket becomes read-only.
2. **Given** a *Resolved* ticket within the reopen window, **When** the requester reopens it with a reason,
   **Then** the status returns to *In Progress* with the same assignee, the reopen count increases, and the
   assignee is notified.
3. **Given** a *Resolved* ticket with no requester action for the auto-close period, **When** the period
   passes, **Then** the system closes it and records "auto-closed" in history.
4. **Given** a *Closed* ticket, **When** the requester has a related new problem, **Then** they can create a
   new ticket that references the closed one. Closed tickets cannot be reopened.

---

### User Story 5 - Notifications (Priority: P1)

Users are told about events that need their attention without having to keep checking: requesters about
replies and status changes on their tickets, and support staff about new assignments, replies and
escalations. Notifications appear in the application and are also sent by email.

**Why this priority**: response time (BO-3) depends on people knowing that action is needed.

**Independent Test**: trigger each notifying event (see FR-040) and verify the in-app entry and the email for
the right recipients only. The actor is never notified of their own action, and internal notes never notify
the requester.

**Acceptance Scenarios**:

1. **Given** an event listed in FR-040, **When** it happens, **Then** each intended recipient gets an in-app
   notification linking to the ticket, and an email if email is enabled for that event.
2. **Given** the email service is unavailable, **When** an event happens, **Then** the ticket action still
   succeeds, the in-app notification is still delivered, and the email is retried later.
3. **Given** unread notifications, **When** the user opens the notifications centre, **Then** they can see
   and open them and mark them read, individually or all at once.

---

### User Story 6 - Manage users, offices, teams and the system catalog (Priority: P1)

An Administrator maintains the reference data the rest of the system depends on:
- the office hierarchy
- user accounts and their roles and offices
- support teams and their members
- the catalog of information systems that tickets can be raised against, each with an owner office and a
  default support team
- ticket categories

**Why this priority**: it is a prerequisite for every other story. Access control also depends on it.

**Independent Test**: as an Administrator, create an office under a parent office, create a user in it with
the Support Agent role, add them to a team, add a system to the catalog with that team as default, then
deactivate the user. Verify the user can no longer sign in and that their past ticket history is kept.

**Acceptance Scenarios**:

1. **Given** an Administrator, **When** they create a user with an office and one or more roles, **Then**
   the user receives credentials through the agreed channel and must change the initial password at first
   sign-in.
2. **Given** a user who is referenced by tickets, **When** they are deactivated, **Then** they can no longer
   sign in, their name still appears in history, and their open assignments are flagged for reassignment.
3. **Given** an Administrator scoped to a region, **When** they manage users, **Then** they can only manage
   users and offices within their own scope.
4. **Given** a catalog system marked inactive, **When** a requester submits a new ticket, **Then** that
   system is no longer offered, but existing tickets keep showing it.

---

### User Story 7 - Audit trail (Priority: P1)

Auditors and Administrators can answer "who did what, and when" for security-relevant actions, using a
tamper-resistant record.

**Why this priority**: accountability, Data Privacy Act compliance and incident investigation all depend on
it (BR-SEC).

**Independent Test**: perform a login failure, a role change, a ticket reassignment and an attachment
download. As an Auditor, find each entry by filtering by actor, action and date.

**Acceptance Scenarios**:

1. **Given** any action listed in FR-060, **When** it happens, **Then** an audit entry records actor,
   timestamp, action, target and relevant before/after values, excluding secrets.
2. **Given** an audit entry, **When** any user (including an Administrator) tries to edit or delete it,
   **Then** no means of doing so exists.

---

### User Story 8 - Role-based dashboards (Priority: P1, basic)

Each user lands on a dashboard relevant to their role:
- **Requester:** what is waiting on them and the status of their open tickets.
- **Agent:** their queue and items that are due.
- **Team Lead:** the team's workload and unassigned tickets.
- **Triage Officer:** the size and age of the intake queue.
- **Management:** headline volume and timeliness figures.

**Why this priority**: it reduces clicks to the most common next action. The basic version is part of the
MVP; the analytics depth is in Story 10.

**Independent Test**: sign in as each role with seeded data. Verify that each dashboard's counts match the
corresponding filtered ticket list and that every count links to that list.

**Acceptance Scenarios**:

1. **Given** a requester with a ticket in *Pending User Response*, **When** they sign in, **Then** that
   ticket is shown first as needing their response.
2. **Given** any dashboard count, **When** the user selects it, **Then** they see the matching filtered list.

---

### User Story 9 - SLA targets and escalation (Priority: P2)

Administrators define response and resolution time targets per priority. Staff see the time remaining on
each ticket. Tickets nearing or past their target are highlighted and escalated to the Team Lead.

**Why this priority**: it is important for timeliness (BO-3), but targets have to be agreed first and the
MVP can operate without automatic escalation.

**Independent Test**: configure targets, create tickets of each priority, and advance time. Verify the
at-risk and breached indicators, the escalation notifications, and that time spent in *Pending User
Response* does not count.

**Acceptance Scenarios**:

1. **Given** SLA targets per priority, **When** a ticket is created or its priority changes, **Then** its
   response and resolution due times are calculated and shown.
2. **Given** a ticket at a configurable percentage of its target with no resolution, **When** that threshold
   is reached, **Then** it is flagged *at risk* and the assignee is notified. On breach, the Team Lead is
   notified and the breach is recorded.

---

### User Story 10 - Reports and analytics (Priority: P2)

Management, Team Leads and Administrators produce reports:
- ticket volume by category, system, office and period
- first-response and resolution times against targets
- open, pending and overdue tickets
- personnel and team workload and throughput
- recurring issues per system
- reopen rates

Each report can be exported.

**Why this priority**: it delivers BO-4 and BO-5. It needs accumulated data and the MVP lifecycle in place.

**Independent Test**: using a seeded dataset with known totals, each report shows the expected figures for
a given filter, and the export contains the same figures.

**Acceptance Scenarios**:

1. **Given** a date range and filters, **When** a report runs, **Then** figures respect the viewer's office
   scope and match the underlying tickets.
2. **Given** a report, **When** it is exported, **Then** the file contains the same figures and contains no
   internal notes or attachment contents.

---

### User Story 11 - Decisions on feature and enhancement requests (Priority: P2)

Feature requests, enhancement recommendations and suggestions are not "fixed" the way bugs are. The System
Owner of the affected system reviews them and records a decision (Approved, Deferred or Declined) with a
rationale, which the requester can see.

**Why this priority**: it routes improvement ideas to the people who can act on them (BO-4).

**Independent Test**: submit a feature request against a system. As its System Owner, record *Deferred*
with a rationale. Verify the requester sees the decision and the request reports reflect it.

**Acceptance Scenarios**:

1. **Given** a request-type ticket assigned for decision, **When** the System Owner records a decision with
   a rationale, **Then** the ticket is resolved with that decision, and the decision is visible to the
   requester and reportable.

---

### User Story 12 - Satisfaction feedback (Priority: P3)

When a ticket closes, the requester can rate the service and leave a comment.

**Why this priority**: useful for quality monitoring, but not essential at launch.

**Independent Test**: close a ticket, submit a rating, and verify it appears in reports and that it can be
given only once per ticket.

**Acceptance Scenarios**:

1. **Given** a ticket the requester has just confirmed, **When** they are offered a rating, **Then** they
   can submit a 1–5 rating and an optional comment, or skip.

---

### User Story 13 - Knowledge base and FAQ (Priority: P3)

Support staff publish answers to common problems. Requesters can browse them, and while writing a new ticket
they are shown articles that may already answer their problem.

**Why this priority**: it reduces repeat tickets over time, but needs content and an owner.

**Independent Test**: publish an article tagged to a system. Start a new ticket for that system with
matching words and verify the article is suggested.

**Acceptance Scenarios**:

1. **Given** published articles, **When** a requester types a subject on the New Ticket form, **Then**
   relevant articles are suggested without blocking submission.

---

### Edge Cases

- **Concurrent edits.** Two staff members act on the same ticket at the same moment (for example, both
  assign it). The second action MUST NOT silently overwrite the first; the user is told the ticket changed
  and shown the current state.
- **Assignee leaves.** A deactivated or transferred assignee still holds open tickets. The tickets are
  flagged for reassignment and appear in the Team Lead's queue.
- **Requester leaves.** A requester is deactivated while their ticket is open. Support can still resolve
  it, the ticket auto-closes as normal, and notifications to inactive accounts are suppressed.
- **Catalog changes.** A system or category is deactivated or renamed. Historical tickets keep showing the
  name that applied when they were filed.
- **Malicious attachments.** An uploaded file is malicious or has a misleading extension. It is rejected or
  quarantined and the user is told it can't be accepted.
- **Upload failure.** An upload fails partway through. The ticket is not submitted with a broken
  attachment, and the user can retry without retyping.
- **Personal data in content.** A requester pastes a password or personal data into the description. The
  form warns them beforehand (privacy notice), and staff can redact content, with the redaction audited.
- **Office restructure.** An office is merged or renamed. Existing tickets keep their historical office,
  and scope follows the current hierarchy.
- **Lost access.** A user loses a role while viewing a ticket. Their next action is refused, and they are
  told why.
- **Stale reopen.** A requester tries to reopen after the reopen window. They are guided to create a new
  ticket that references the old one.
- **Spam or floods.** One user submits many tickets in a short time. Submission is rate-limited per user,
  and staff can merge or reject duplicates in bulk.
- **Notification backlog.** A large backlog builds up after an email outage. Emails are sent in order
  without duplicates, and stale ones are dropped once they are irrelevant.

## Requirements *(mandatory)*

### Functional Requirements

**Ticket submission and tracking (BR-A)**

- **FR-001**: Authorised users MUST be able to submit a ticket with category, affected system, subject,
  description and optional attachments. *(BR-A)*
- **FR-002**: The category list MUST be configurable and initially seeded with: Complaint, Technical Issue,
  System Bug / Error, Feature Request, System Enhancement Recommendation, Suggestion, General Inquiry,
  Other Concern. Each category MUST be mapped to a handling type: *Incident*, *Request* or *Inquiry*.
  *(BR-A)*
- **FR-003**: "Complaint" MUST cover only complaints about BFP information systems and ICT support
  service. The form MUST state that complaints about personnel conduct belong to the existing BFP
  administrative or grievance channels. Anonymous submission is not supported. *(BR-A; PO decision
  2026-11-23)*
- **FR-004**: The system MUST generate a unique, human-readable reference number at submission, in the
  format `ISP-YYYY-NNNNNN` (a six-digit sequence across the Bureau that restarts each year), which reveals
  no personal data. *(BR-A; PO decision 2026-11-23)*
- **FR-005**: Attachments MUST be limited to an allow-list of file types, a maximum size per file, and a
  maximum count per message and per ticket, checked by actual file content, not only by name. *(BR-A, BR-SEC)*
- **FR-006**: The submission form MUST show a privacy notice and guidance not to include passwords and to
  redact personal data where possible. *(BR-SEC)*
- **FR-007**: Requesters MUST be able to list, filter and search their own tickets and view the status,
  user-visible history and attachments of each. *(BR-A)*
- **FR-008**: Every change to a ticket MUST be kept in an immutable ticket history with actor, timestamp and
  details. This includes status, assignment, priority, category and system changes, messages, attachments
  and links. *(BR-A, BR-C)*
- **FR-009**: Users MUST be able to add further attachments and messages to a ticket that is not closed or
  rejected. *(BR-A, BR-D)*
- **FR-010**: Per-user submission rate limits MUST prevent ticket flooding. *(BR-SEC)*

**Assignment and management (BR-B)**

- **FR-020**: Triage Officers MUST be able to view an untriaged queue, correct category and affected system,
  set priority, and assign a team and optionally an agent. *(BR-B)*
- **FR-021**: Priority MUST use a defined scale (default: Low, Medium, High, Critical), with a written
  definition for each level. Requesters MAY indicate urgency, but only support roles set the official
  priority. *(BR-B)*
- **FR-022**: Team Leads and Triage Officers MUST be able to reassign tickets. Escalation MUST be an
  explicit action that records a reason and either raises priority or moves the ticket to a higher-tier
  team or a Team Lead. *(BR-B)*
- **FR-023**: On submission, a ticket MUST be routed automatically to the default support team of its
  affected system and placed in that team's queue with status *Submitted*. Triage Officers MUST be able to
  monitor all incoming tickets in their scope and correct the team, category, system or priority. Tickets
  whose system has no default team go to the Triage Officers' queue. *(BR-B; PO decision 2026-11-23)*
- **FR-024**: Tickets MUST be linkable as *duplicate of* or *related to* other tickets, and duplicates MUST
  be rejectable in bulk. *(BR-B)*
- **FR-025**: Support staff MUST be able to record actions taken, remarks and a resolution summary. *(BR-B)*

**Status lifecycle (BR-C)**

- **FR-030**: Tickets MUST follow the lifecycle *Submitted → Assigned → In Progress ⇄ Pending User Response
  → Resolved → Closed*, with *Rejected* as an alternative terminal status from Submitted or Assigned. No
  other transitions are permitted. *(BR-C)*
- **FR-031**: Each transition MUST be allowed only to the roles in this matrix, checked by the server:

  | From → To | Allowed |
  |---|---|
  | Submitted → Assigned | Triage Officer, Team Lead |
  | Submitted/Assigned → Rejected (reason required) | Triage Officer, Team Lead |
  | Assigned → In Progress | Assignee, Team Lead |
  | In Progress → Pending User Response | Assignee |
  | Pending User Response → In Progress | Automatically on requester reply; or Assignee |
  | In Progress → Resolved (summary required) | Assignee, Team Lead |
  | Resolved → Closed | Requester confirms; or the system after the auto-close period |
  | Resolved → In Progress (reopen, reason required) | Requester, within the reopen window |
  | Pending User Response → Closed | The system, after the no-response period, with notice |

  *(BR-C)*
- **FR-032**: Reopening MUST be recorded as an event and counted per ticket. It is not a separate status.
  *(BR-C)*
- **FR-033**: The first-response time MUST be recorded when support first acts on a ticket in a way the
  requester can see. A separate "Acknowledged" status is not used. *(BR-C, BR-G)*
- **FR-034**: Closed and Rejected tickets MUST be read-only except for audit-logged administrative
  redaction. Only Administrators, and Team Leads for their own team's tickets, may redact a description,
  message or attachment, on any status. *(BR-C, BR-SEC; PO-4)*
- **FR-035**: Auto-close and reopen periods MUST be configurable. Defaults: 7 days (exact 24-hour periods) after
  *Resolved*, and 14 days without a reply in *Pending User Response*, with a reminder sent before
  closing. *(BR-C)*

**Communication and notifications (BR-D)**

- **FR-040**: The system MUST notify:
  - the requester on submission, status changes, public replies and resolution
  - the assignee or team on assignment, reassignment, requester replies, reopening and escalation
  - the Team Lead on escalation

  Notifications go in-app and by email. *(BR-D)*
- **FR-041**: Messages MUST be either *public replies* or *internal notes*. Internal notes MUST never be
  visible to, or notify, the requester. *(BR-D)*
- **FR-042**: The actor MUST NOT be notified of their own action. Notifications MUST NOT contain attachment
  contents, and email bodies MUST contain only the minimum ticket information plus a link. *(BR-D, BR-SEC)*
- **FR-043**: Email delivery failures MUST NOT block or roll back the triggering action, and MUST be
  retried. *(BR-D)*
- **FR-044**: Users MUST be able to view, open and mark notifications read in a notifications centre.
  *(BR-D)*
- **FR-045** (P2): Users MAY choose which events also send email. In-app notifications for assigned work
  MUST stay on. *(BR-D)*

**Dashboards and reporting (BR-E)**

- **FR-050**: Each role MUST have a landing dashboard as described in User Story 8. Every figure MUST link
  to the matching filtered list. *(BR-E)*
- **FR-051** (P2): The system MUST provide reports on:
  - volume by category, system, office and period
  - first-response and resolution times
  - open, pending and overdue tickets
  - workload and throughput per person and team
  - recurring issues per system
  - reopen rate
  - request decisions

  Reports MUST be exportable (spreadsheet and printable formats). *(BR-E)*
- **FR-052**: All lists, dashboards and reports MUST respect the viewer's role and office scope. *(BR-E,
  BR-F)*

**Users, organization and access (BR-F)**

- **FR-060**: The system MUST keep an append-only audit trail of:
  - sign-in success and failure, lockouts and unlocks, password changes or resets, MFA enrolment and
    reset, and session revocation
  - user, role, office, team, catalog, category and setting changes
  - ticket workflow actions, attachment downloads, redactions and bulk user imports

  Each entry has actor, time, action, target and non-sensitive before/after values. *(BR-G, BR-SEC)*
- **FR-061**: Access MUST be role-based with the roles listed above. A user MAY hold several roles. Every
  action MUST be authorised on the server. *(BR-F)*
- **FR-062**: The organisation MUST be modelled as the BFP office hierarchy: National Headquarters, Regional
  Offices, District/Provincial Offices, City/Municipal Fire Stations, plus units within an office. A user's
  scope derives from their office and role. *(BR-F)*
- **FR-063**: Records outside a user's scope MUST behave as if they do not exist. *(BR-F, BR-SEC)*
- **FR-064**: iSUPPORT MUST be open to all BFP personnel. Accounts MUST be created by Administrators,
  either individually or by bulk import of a personnel list, with per-row validation and an error report.
  Office-scoped Administrators may create accounts only within their scope. Self-registration is not
  supported. *(BR-F; PO decision 2026-11-23)*
- **FR-065**: Accounts MUST:
  - be forced to change the initial password at first sign-in
  - meet a minimum password policy: at least 12 characters, no composition rules, and not on a common or
    breached password list or equal to the user's email
  - lock temporarily after repeated failed sign-ins
  - be deactivatable without deleting history *(BR-F, BR-SEC)*
- **FR-065a**: Users MUST be able to reset a forgotten password themselves through a single-use,
  time-limited link sent to their registered official email. Administrators MUST always be able to reset a
  user's password, which forces a change at the next sign-in. Reset requests MUST NOT reveal whether an
  account exists. *(BR-F, BR-SEC; clarified 2026-11-23)*
- **FR-065b**: Because the system is internet-facing, a second sign-in factor MUST be supported for
  Administrator accounts, with enforcement configurable. Sign-in and reset endpoints MUST be rate-limited.
  *(BR-SEC; clarified 2026-11-23)*
- **FR-066**: The personnel profile MUST hold only what operations need: name, rank or position, office,
  unit, official email and contact number. *(BR-F, BR-SEC)*
- **FR-067**: Administrators MUST be able to manage support teams (members, Team Lead, tier) and the system
  catalog (name, description, owner office, default team, active flag). *(BR-F, BR-G)*
- **FR-068**: User identity MUST be designed so a future single sign-on or shared BFP directory can replace
  local accounts without changing roles or scope. Single sign-on itself is out of scope for this release.
  *(BR-F)*
- **FR-069a**: The requester's view MUST show the handling support team's name, not the individual
  assignee's name. *(BR-F; PO decision 2026-11-23)*
- **FR-069**: A ticket, its messages and its attachments MUST be visible only to:
  - its requester
  - support staff (Triage Officers, the assigned team's Agents and Team Lead) whose scope covers it
  - the System Owner of its affected system
  - Administrators, Management and Auditors within their scope

  No other personnel may view it, including colleagues and supervisors in the requester's own office.
  Internal notes are further excluded from the requester (FR-041). *(BR-F, BR-SEC; clarified 2026-11-23)*

**SLA, request decisions, feedback, knowledge base (BR-G)**

- **FR-070** (P2): Administrators MUST be able to set first-response and resolution targets per priority.
  Due times MUST be calculated in office hours, Monday to Friday 08:00–17:00 Philippine Standard Time,
  excluding dates in an administrator-maintained holiday calendar. **Critical** tickets count in
  continuous 24/7 time. Time spent in *Pending User Response* MUST NOT count. The office hours and the
  priorities that use 24/7 time MUST be configurable. *(BR-G; clarified 2026-11-23)*
- **FR-071** (P2): Tickets MUST show an at-risk indicator at a configurable threshold (default 75% of the
  target) and a breached indicator past the target. The assignee is notified at the threshold and the Team
  Lead on breach. *(BR-G)*
- **FR-072** (P2): Request-type tickets MUST be resolved with a System Owner decision (Approved, Deferred or
  Declined) and a rationale visible to the requester. *(BR-B, BR-G)*
- **FR-073** (P3): Requesters MAY rate a closed ticket once, from 1 to 5, with an optional comment. *(BR-G)*
- **FR-074** (P3): Support staff MUST be able to author, publish and retire knowledge-base and FAQ articles
  tagged by system and category. The New Ticket form MAY suggest relevant articles. *(BR-G)*

**Usability and accessibility (BR-UX)**

- **FR-080**: All screens MUST meet WCAG 2.2 Level AA, including keyboard operation, visible focus, labelled
  controls and status not conveyed by colour alone. On navigation to a new page, focus MUST move to the
  page's main heading. *(BR-UX)*
- **FR-081**: All requester screens MUST be fully usable on a mobile phone. Staff screens MUST offer every
  action on tablet and mobile, with desktop as the primary target. On phones, layouts MAY simplify: tables
  become cards, and charts show their table alternative. *(BR-UX; clarified 2026-12-01)*
- **FR-082**: Every list and detail view MUST present loading, empty, error and success states. Destructive
  or irreversible actions MUST ask for confirmation: reject (single and bulk), resolve, confirm-close,
  reopen, redact, deactivate a user or office, reset a user's MFA, and commit a bulk import. *(BR-UX)*
- **FR-083**: Ticket statuses and priorities MUST look the same everywhere, each with text, icon and colour.
  *(BR-UX)*

### Non-Functional Requirements

- **NFR-001 Privacy**: The system MUST satisfy the Data Privacy Act of 2012 and applicable NPC issuances. A
  Privacy Impact Assessment and DPO review are required before go-live. *(BR-SEC)*
- **NFR-002 Security**: iSUPPORT is **internet-facing over HTTPS only**. Protection against injection,
  XSS, CSRF, broken access control, brute force and session attacks MUST be verified by tests and by a
  pre-release security review (including a vulnerability assessment or penetration test). Security headers
  and TLS 1.2 or later MUST be enforced. The penetration test is performed in-house by BFP, against a written test plan.
  *(BR-SEC; clarified 2026-11-23; revised by PO 2026-12-03, no outside team)*
- **NFR-003 Performance**: The design load is about **35,000 accounts, 500 concurrent users and 5,000 new
  tickets a month**. At that load, ticket lists and detail pages MUST appear in under 2 seconds for 95% of
  requests, and standard reports covering 12 months MUST complete in under 10 seconds. All lists MUST be
  paginated. *(BR-SEC §Scalability; clarified 2026-11-23)*
- **NFR-004 Scalability**: Adding offices, users and systems across all regions MUST require configuration
  only, not code changes. The data design MUST stay within NFR-003 targets with at least 5 years of
  accumulated tickets (about 300,000).
- **NFR-005 Availability**: Target availability is 99.5% during BFP office hours, with planned maintenance
  announced in advance. *[ASSUMPTION]*
- **NFR-006 Backup**: The database and attachments MUST be backed up daily, with restoration tested at
  least quarterly. *[ASSUMPTION]*
- **NFR-007 Time**: All times MUST be displayed in Philippine Standard Time.
- **NFR-008 Language**: The interface is in English. *[ASSUMPTION, see Assumptions]*

### Key Entities

- **Office**: a BFP organisational unit in the hierarchy (NHQ, Regional, District/Provincial,
  City/Municipal Station), with a parent office and an active flag.
- **Unit**: a sub-division within an office, such as an ICT section.
- **User / Personnel**: an account holder with profile, office, unit, one or more roles, and status
  (active or deactivated).
- **Role**: a named set of permissions, applied within the office scope.
- **Support Team**: a group of agents with a Team Lead and a tier, attached to an office.
- **Information System (Catalog entry)**: a system or service tickets are raised against, with an owner
  office (System Owner), a default support team and an active flag.
- **Category**: a ticket classification with a handling type (Incident, Request or Inquiry).
- **Ticket**: reference number, requester, requester's office at submission, category, affected system,
  subject, description, priority, status, team, assignee, timestamps (submitted, first response, resolved,
  closed), reopen count, and resolution summary or decision.
- **Ticket Event (history)**: an immutable record of a change to a ticket.
- **Message**: a public reply or internal note on a ticket, with author and time.
- **Attachment**: a file linked to a ticket or message, with uploader, type, size and stored securely.
- **Ticket Link**: a duplicate-of or related-to relationship between tickets.
- **Notification**: an in-app notice for a user about a ticket event, with a read flag and email delivery
  status.
- **SLA Policy** (P2): targets per priority.
- **Audit Entry**: an append-only security and administrative event record.
- **Satisfaction Rating** (P3) and **Knowledge Article** (P3).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time requester can submit a complete ticket with an attachment in under 3 minutes,
  without help, in usability testing with at least 5 representative personnel.
- **SC-002**: 100% of tickets have a reference number and complete history from submission to closure,
  verified by audit sampling.
- **SC-003**: Once support operations begin, no ticket remains unassigned for more than one business day.
  *[ASSUMPTION on threshold]*
- **SC-004**: Median first-response and resolution times are measurable per priority, team and system from
  day one. After 3 months, at least 90% of tickets meet the agreed SLA targets. *(Targets to be agreed.)*
- **SC-005**: The share of concerns raised through informal channels (chat, phone) falls by at least 70%
  within 6 months of rollout, measured by survey of ICT staff. *[ASSUMPTION]*
- **SC-006**: Authorization tests show zero cases of a user viewing or changing a ticket, attachment or
  report outside their role or office scope.
- **SC-007**: An in-house accessibility review (PO 2026-12-03), with manual keyboard and screen-reader checks, of the key flows (sign-in, new ticket, ticket detail,
  work queue) finds no WCAG 2.2 AA blocking issues.
- **SC-008**: Management can produce the monthly ICT support report in under 5 minutes, without manual
  data compilation.

## Assumptions

- Users access iSUPPORT through a web browser on BFP-provided or personal devices, **over the internet via
  HTTPS** (clarified 2026-11-23). The hosting location (BFP data centre, government cloud or VPS) is still
  to be decided in planning.
- Release 1 uses standalone iSUPPORT accounts (PO decision, 2026-11-23). Single sign-on or a shared BFP
  directory is a later enhancement (FR-068).
- An SMTP relay will be provided by BFP (clarified 2026-11-23). If it is unavailable or late, in-app
  notifications and administrator password resets keep the system usable.
- The priority scale defaults to Low, Medium, High and Critical. SLA targets are configurable and will be
  agreed with the PO before P2 is enabled.
- Default auto-close periods: 7 days after Resolved, and 14 days in Pending User Response (FR-035), both
  configurable.
- Default attachment limits: images, PDF, common office documents and plain-text logs, up to 10 MB per file
  and 5 files per message, 20 per ticket. Configurable, with the final values to be confirmed.
- Retention: tickets and attachments are retained until a retention schedule is confirmed with the BFP
  records officer and DPO. No automatic deletion happens in release 1.
- Interface language is English. Filipino support may be added later.
- External vendors are not given access in release 1.
- The applicable NPC circulars will be confirmed with the BFP Data Protection Officer.
- Data-subject requests (access, correction), the privacy notice wording (FR-006) and personal-data breach
  response are handled by the BFP Data Protection Officer outside iSUPPORT. Users can view their own
  profile, administrators correct records, and the audit trail supports breach investigation. The form
  shows placeholder notice text until the DPO supplies the final wording (PO decision 2026-12-01).
- **Out of scope for this release**: SMS notifications, a public (non-personnel) portal, single sign-on,
  automatic ticket creation from email, integration with source systems beyond a pre-filled link, and
  asset or hardware inventory management.
