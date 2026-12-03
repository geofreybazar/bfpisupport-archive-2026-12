# REST API Contract: BFP iSUPPORT (release P1, with P2 and P3 outlined)

| | |
|---|---|
| **Status** | Approved by PO 2026-11-25 |
| **Conventions** | [conventions.md](conventions.md): envelope, errors, CSRF, pagination |
| **Schemas** | Named Zod schemas live in `shared/src/schemas/**`. The names below are those exports |

Auth column:
- `public` means `@Public()`.
- `self` means any signed-in user acting on their own data.
- `P:<permission>` means `@RequirePermission`. The role-to-permission map is in
  [authorization-matrix.md](authorization-matrix.md).
- *Vis* means the endpoint also applies the ticket visibility predicate (R-08). An invisible ticket
  returns 404.

## Auth (`identity` module): FR-065, FR-065a, FR-065b, US-6

| Method | Path | Auth | Body / query → response | Notes |
|---|---|---|---|---|
| POST | /auth/sign-in | public, rate-limited | `SignInInput {email, password}` → `SessionUser` or `{mfaRequired: true, challengeId}` | Sets the cookies. Audited for success and failure |
| POST | /auth/mfa/verify | public (challenge) | `{challengeId, code}` → `SessionUser` | TOTP or recovery code |
| POST | /auth/refresh | cookie | → 204 | Rotates the token; reuse revokes the family |
| POST | /auth/sign-out | self | → 204 | Revokes the family |
| GET | /auth/me | self, `@AllowPendingPasswordChange` | → `SessionUser {id, name, rank, office, roles[], permissions[], mustChangePassword, mfa}` | |
| POST | /auth/change-password | self, `@AllowPendingPasswordChange` | `ChangePasswordInput {currentPassword, newPassword}` → 204 | Revokes other sessions |
| POST | /auth/forgot-password | public, rate-limited | `{email}` → 202 always | Never reveals whether the account exists |
| POST | /auth/reset-password | public, rate-limited | `{token, newPassword}` → 204 | Also used for the initial-set token |
| POST | /auth/mfa/enroll | self | → `{otpauthUri, secretForManualEntry}` | |
| POST | /auth/mfa/activate | self | `{code}` → `{recoveryCodes[10]}` | The codes are shown once |

## Reference data for forms (`catalog` module)

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | /catalog/categories | self | Active `CategoryOption[]` (name, description, handlingType, descriptionPrompt, isComplaint) |
| GET | /catalog/systems | self | Active `SystemOption[]` (id, name, description) |
| GET | /catalog/priorities | self | `PriorityDefinition[]` (FR-021 text) |
| GET | /catalog/attachment-limits | self | `{maxBytes, maxPerMessage, maxPerTicket, allowedKinds[]}` for FileUpload hints (added in T089; the server still checks every file) |

## Attachments (`attachments` module): FR-005, R-11

| Method | Path | Auth | Body → response | Notes |
|---|---|---|---|---|
| POST | /attachments | `P:ticket.attach`, rate-limited | multipart `file` → `StagedAttachment {id, name, mimeType, sizeBytes}` | Sniffing and scanning happen synchronously. Errors are 413, 415 or 422 |
| DELETE | /attachments/:id | self (uploader, while staged) | → 204 | |
| GET | /attachments/:id/download | Vis | → a stream | Sends `attachment`, `nosniff` and `no-store`. **Audited.** An internal-note attachment returns 404 to a requester |

## Tickets (`tickets` and `workflow` modules)

| Method | Path | Auth | Body / query → response | FR / US |
|---|---|---|---|---|
| POST | /tickets | `P:ticket.create`, rate-limited, optional Idempotency-Key | `CreateTicketInput {categoryId, systemId \| null, subject, description, requesterUrgency?, attachmentIds[], relatedToReference?}` → `TicketCreated {referenceNumber, status, routedTo: {teamName} \| "triage"}` | FR-001–006, FR-023, US-1 |
| GET | /tickets/mine | self | `MyTicketsQuery {status[]?, q?, from?, to?, page…}` → `Page<TicketSummaryRequester>` | FR-007 |
| GET | /tickets | `P:ticket.list.scoped` | `TicketListQuery {preset: queue_me \| queue_team \| triage \| all, status[]?, priority[]?, teamId?, systemId?, categoryId?, officeId? (with its sub-offices), assignee? (`none` \| user id), q?, from?, to?, sort, page…}` → `Page<TicketSummaryStaff>` | FR-020, FR-052, IA §4.3 |
| GET | /tickets/:ref | Vis | → `TicketDetailRequester` or `TicketDetailStaff` (the projection follows the caller's relation) | FR-007, FR-008, FR-069a |
| GET | /tickets/:ref/timeline | Vis | `page…` → `Page<TimelineItem>` (messages, events and attachments, filtered by visibility) | FR-008, FR-041 |
| POST | /tickets/:ref/messages | Vis + (requester → public only; staff → `P:ticket.message.internal` for notes) | `AddMessageInput {kind, body, attachmentIds[]}` → `TimelineItem` | FR-009, FR-041. A requester reply on PENDING runs the `resume` transition automatically |
| POST | /tickets/:ref/actions/assign | Vis + relation | `AssignInput {expectedVersion, teamId, assigneeId?, priority}` | FR-020, FR-031 |
| POST | /tickets/:ref/actions/reassign | Vis + relation | `{expectedVersion, teamId?, assigneeId?, reason}` | FR-022 |
| POST | /tickets/:ref/actions/escalate | Vis + relation | `{expectedVersion, reason, priority?, teamId?, toLead?: boolean}`, needing at least one target | FR-022 |
| POST | /tickets/:ref/actions/set-priority | Vis + relation | `{expectedVersion, priority}` | FR-021 |
| POST | /tickets/:ref/actions/reclassify | Vis + `P:ticket.triage` | `{expectedVersion, categoryId?, systemId?}` | FR-020, FR-023 |
| POST | /tickets/:ref/actions/reject | Vis + relation | `{expectedVersion, reason, note?, duplicateOfReference?}` | FR-024 |
| POST | /tickets/:ref/actions/start | Vis + relation | `{expectedVersion}` | FR-031, FR-033 |
| POST | /tickets/:ref/actions/await-requester | Vis + relation | `{expectedVersion, message}`; the message is posted as a public reply | FR-031 |
| POST | /tickets/:ref/actions/resume | Vis + relation | `{expectedVersion}` | |
| POST | /tickets/:ref/actions/resolve | Vis + relation | `{expectedVersion, resolutionSummary}` | FR-025, US-3 scenario 4 |
| POST | /tickets/:ref/actions/confirm | Vis + requester | `{expectedVersion}` | US-4 |
| POST | /tickets/:ref/actions/reopen | Vis + requester | `{expectedVersion, reason}` → 410 after the window | FR-032, US-4 |
| POST | /tickets/:ref/links | Vis + `P:ticket.triage` or teamLead | `{type: RELATED_TO, targetReference}` | FR-024 |
| POST | /tickets/bulk/reject | `P:ticket.triage` | `{items: [{reference, expectedVersion}] (max 100), reason, duplicateOfReference?}` → per-item results | FR-024, edge case: floods |
| POST | /tickets/bulk/assign | `P:ticket.triage` | `{items[], teamId, priority?}` → per-item results | IA §4.3 |
| POST | /tickets/:ref/redactions | Vis + `P:content.redact` **[PO-4]** | `{target: description \| message \| attachment, targetId?, reason}` | FR-034, edge case: personal data |
| GET | /tickets/:ref/assignable | Vis + `P:ticket.assign` | → teams and members for the assign dialog | |

Every action returns the updated `TicketDetailStaff` or `TicketDetailRequester` projection. They fail
with `INVALID_TRANSITION`, `TICKET_CHANGED` or `FORBIDDEN` as the conventions describe.

## Notifications (`notifications` module): FR-044

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | /notifications | self | `{unreadOnly?, page…}` → `Page<NotificationItem>` |
| GET | /notifications/unread-count | self | Polled every 60 s (FIIS pattern) |
| POST | /notifications/:id/read · /notifications/read-all | self | |

## Dashboards (`dashboards` module): FR-050, US-8

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | /dashboards/requester | self | Waiting-for-you list, open/resolved/closed counts, each with a `listQuery` the UI links to |
| GET | /dashboards/agent | `P:dashboard.agent` | IA §3.2 counts and lists |
| GET | /dashboards/team-lead | `P:dashboard.lead` | IA §3.3, including workload by member and age bands |
| GET | /dashboards/triage | `P:dashboard.triage` | IA §3.4 |
| GET | /dashboards/management | `P:dashboard.management` | `{period: this_month \| last_month \| this_quarter \| this_year, officeId?}` → W18 figures |

Every count is computed with **the same query builder** as `GET /tickets`, given the `listQuery` it
returns. That guarantees "count = list" (US-8 independent test).

## Administration (`organization`, `catalog`, `settings` and `identity` modules): FR-062–FR-068, US-6

The usual shape is list (paginated and searchable) / get / create / update / deactivate. There is no
DELETE for entities that history refers to. Every write is audited in the same transaction, and scope
comes from the admin's office subtree.

| Resource | Paths | Auth | Notable rules |
|---|---|---|---|
| Offices | `GET /admin/offices/tree`, `GET/POST /admin/offices`, `PATCH /admin/offices/:id`, `POST /admin/offices/:id/deactivate`, `POST /admin/offices/:id/move` | `P:admin.offices` | Level rules (data-model §1). A move rewrites the subtree paths |
| Units | `GET/POST /admin/offices/:id/units`, `PATCH /admin/units/:id` | `P:admin.offices` | |
| Users | `GET/POST /admin/users`, `GET/PATCH /admin/users/:id`, `PUT /admin/users/:id/roles`, `POST /admin/users/:id/deactivate` / `reactivate` / `reset-password` / `unlock` / `reset-mfa` | `P:admin.users` | Cannot grant roles beyond the admin's own scope. Deactivation revokes sessions and flags open assignments for reassignment (US-6 scenario 2) |
| Bulk import | `GET /admin/users/import/template`, `POST /admin/users/import/preview` (multipart CSV), `POST /admin/users/import/commit` `{previewId}`, `GET /admin/users/import/:id/result.csv` | `P:admin.users` | R-19. CSV output is guarded against formula injection (FIIS `csv.ts`) |
| Teams | `GET/POST /admin/teams`, `PATCH /admin/teams/:id`, `PUT /admin/teams/:id/members`, `POST /admin/teams/:id/deactivate` | `P:admin.teams` | The lead must be a member with `TEAM_LEAD` |
| Systems | `GET/POST /admin/systems`, `PATCH /admin/systems/:id`, `POST …/deactivate` | `P:admin.catalog` | |
| Categories | `GET/POST /admin/categories`, `PATCH /admin/categories/:id`, `POST …/deactivate` | `P:admin.catalog` | |
| Settings | `GET /admin/settings`, `PATCH /admin/settings/:key` | `P:admin.settings` | Each value is validated by its per-key Zod schema |

## Audit (`audit` module): FR-060, US-7

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | /audit | `P:audit.read` | `{from, to (required, maximum 366 days), actorId?, action[]?, targetType?, targetId?, page…}`, scoped by office. There are no write endpoints at all (US-7 scenario 2) |
| GET | /admin/:resource/:id/audit | `P:admin.*` | The "audit history at the bottom" of each admin detail page (IA §4.4) |

## Later phases (contract outline; detailed in that phase's planning)

| Phase | Endpoints |
|---|---|
| P2 SLA | `GET/PUT /admin/sla-policies`, `GET/POST/DELETE /admin/holidays`. Ticket DTOs gain `sla {responseDueAt, resolutionDueAt, state: on_track \| at_risk \| breached \| paused}` |
| P2 Decisions | `POST /tickets/:ref/actions/decide {expectedVersion, decision, rationale}` (System Owner, request-type only) |
| P2 Reports | `GET /reports/:report?{filters}` and `GET /reports/:report/export?format=xlsx\|csv\|print` |
| P2 Preferences | `GET/PUT /profile/notification-preferences` |
| P3 Feedback | `POST /tickets/:ref/rating {rating, comment?}` (once) |
| P3 Knowledge base | `GET /kb/articles?q&systemId`, `GET /kb/articles/:slug`, `GET /kb/suggest?subject&systemId`, `/admin/kb/*` CRUD |
