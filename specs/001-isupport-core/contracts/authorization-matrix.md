# Authorization Matrix: BFP iSUPPORT

| | |
|---|---|
| **Status** | Approved by PO 2026-11-25 |
| **Implements** | FR-031, FR-052, FR-061, FR-063, FR-069, FR-069a · research R-08 |
| **Source of truth in code** | `shared/src/auth/permissions.ts` (a typed `Record<Role, readonly Permission[]>`) and `backend/src/modules/workflow/domain/transitions.ts` |

Authorization runs in three layers, all on the server:
1. **Permission:** does any of the user's roles grant it? If not, the answer is 403.
2. **Visibility:** can the user see this record? If not, the answer is 404 (FR-063).
3. **Relation and transition:** for ticket actions, the user's relation to the ticket (assignee, team
   lead, triage, requester) must be allowed for this action from the current status. If not, the answer
   is 403 `FORBIDDEN` or 409 `INVALID_TRANSITION`.

Layer 2 is checked before layer 3, so an invisible ticket never reveals its state.

## 1. Role → permission

| Permission | Req | Agent | Lead | Triage | SysOwner | Admin | Mgmt | Auditor |
|---|---|---|---|---|---|---|---|---|
| ticket.create, ticket.attach, ticket.read.own | ● | ● | ● | ● | ● | ● | ● | ● |
| ticket.list.scoped (GET /tickets) | | ● | ● | ● | ● | ● | ● (read) | ● (read) |
| ticket.message.internal | | ● | ● | ● | ● | | | |
| ticket.work (start, await, resume, resolve) | | ● | ● | | | | | |
| ticket.assign / reassign | | | ● | ● | | | | |
| ticket.escalate | | ● | ● | ● | | | | |
| ticket.set-priority | | ● | ● | ● | | | | |
| ticket.triage (reclassify, reject, link, bulk) | | | ● (own team) | ● | | | | |
| ticket.decide (P2) | | | | | ● | | | |
| content.redact **[PO-4]** | | | ● (own team) | | | ● | | |
| dashboard.agent / .lead / .triage / .management | | agent | lead | triage | | management | management | |
| admin.users, admin.offices, admin.teams, admin.catalog, admin.settings | | | | | | ● | | |
| audit.read | | | | | | ● | | ● |
| reports.read (P2) | | | ● (own team) | | ● (own systems) | ● | ● | |

Every user also has `REQUESTER`, so these sets are unions.

## 2. Visibility: which tickets a user can see (FR-069, R-08)

A user sees a ticket if **any** row applies to them.

| Relation | Condition | Sees internal notes and the staff projection? |
|---|---|---|
| Requester | `ticket.requesterId = me` | No. The requester projection shows the team name only (FR-069a) |
| Team member or lead | `ticket.teamId ∈ myTeams` | Yes |
| Triage Officer | `ticket.office.path` starts with `myOffice.path` | Yes |
| System Owner | `ticket.system.ownerOfficeId = myOfficeId` and I hold `SYSTEM_OWNER` | Yes |
| Admin, Management, Auditor | `ticket.office.path` starts with `myOffice.path` | Yes (read only, unless another permission grants an action) |

**Nobody else** sees the ticket, including supervisors and colleagues in the requester's own office
(FR-069). If a user has several relations, the most privileged projection is used, so a staff member
viewing a ticket they submitted *and* handle sees the staff view.

## 3. Ticket action → allowed relation (FR-031)

| Action | From | Assignee | Team Lead (of the ticket's team) | Triage (in scope) | Requester | System |
|---|---|---|---|---|---|---|
| assign | SUBMITTED | | ● | ● | | |
| reassign | ASSIGNED, IN_PROGRESS, PENDING | | ● | ● | | |
| escalate | any open status | ● | ● | ● | | (P2: on SLA breach) |
| set-priority | any open status | ● | ● | ● | | |
| reclassify | any open status | | ● | ● | | |
| reject | SUBMITTED, ASSIGNED | | ● | ● | | |
| start | ASSIGNED | ● | ● | | | |
| await-requester | IN_PROGRESS | ● | | | | |
| resume | PENDING | ● | | | (by replying) | |
| resolve | IN_PROGRESS | ● | ● | | | |
| confirm | RESOLVED | | | | ● | |
| reopen | RESOLVED (within the window) | | | | ● | |
| auto-close | RESOLVED, PENDING | | | | | ● |
| public reply | any open status | ● | ● | ● | ● | |
| internal note | any open status | ● | ● | ● | | |
| decide (P2) | IN_PROGRESS, request-type only | | | | | System Owner |

"Open" means not CLOSED and not REJECTED.

## 4. Required tests per route (constitution §V)

Each route in [rest-api.md](rest-api.md) gets at least three API tests:

| Case | Expected result |
|---|---|
| allowed role on an in-scope record | 2xx |
| a role without the permission | 403 |
| an allowed role on an out-of-scope record | **404** |

For ticket actions there is also a **table-driven test** over §3. Every action, run from every status by
every relation, returns the expected 2xx, 403 or 409 result.
