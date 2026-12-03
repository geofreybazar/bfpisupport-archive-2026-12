# Notification Events Contract: BFP iSUPPORT

| | |
|---|---|
| **Status** | Approved by PO 2026-11-25 |
| **Implements** | FR-040–FR-043, US-5 · research R-12 |
| **Code** | `backend/src/modules/notifications/domain/resolve-recipients.ts` (pure function, unit-tested) |

**Rules that apply to every event:**
- The actor is never a recipient (FR-042), except for receipts they asked for: `TICKET_RECEIVED` (the
  submission receipt with the reference number, quickstart V1) and `ACCOUNT_*` emails.
- Users with status `DEACTIVATED` are dropped.
- The requester never receives anything triggered by an internal note (FR-041).
- Recipients are de-duplicated: one notification per user per event.

| Event (`NotificationType`) | Trigger | Recipients | Email (P1) |
|---|---|---|---|
| `TICKET_RECEIVED` | Submission | Requester | Yes |
| `TICKET_ROUTED_TO_TEAM` | Submission with a default team | Team members | Yes |
| `TICKET_NEEDS_TRIAGE` | Submission without a default team | Triage Officers in scope | Yes |
| `TICKET_ASSIGNED` | assign, or reassign to a person | Assignee, or team members if there is no assignee | Yes |
| `TICKET_REASSIGNED_AWAY` | reassign | Previous assignee | No (in-app) |
| `TICKET_STATUS_CHANGED` | start, await-requester, resume, reject | Requester | Yes |
| `TICKET_PUBLIC_REPLY` | public reply by staff | Requester | Yes |
| `TICKET_REQUESTER_REPLY` | public reply by the requester | Assignee, or the team | Yes |
| `TICKET_RESOLVED` | resolve | Requester (the summary appears **in-app only**; the email carries a link) | Yes |
| `TICKET_REOPENED` | reopen | Assignee, Team Lead | Yes |
| `TICKET_ESCALATED` | escalate | Team Lead, plus the new team or assignee | Yes |
| `TICKET_PENDING_REMINDER` | Scheduler, `pendingReminderDaysBefore` days before auto-close | Requester | Yes |
| `TICKET_AUTO_CLOSED` | Scheduler | Requester | Yes |
| `ASSIGNMENTS_NEED_REASSIGNMENT` | A user is deactivated with open assignments | Team Lead of each affected team | Yes |
| `ACCOUNT_*` (password set or reset link, password changed, locked) | Identity events | The account holder | Yes, as a transactional email that is always sent and bypasses preferences |
| `SLA_AT_RISK` / `SLA_BREACHED` (P2) | Scheduler | Assignee / Team Lead | Yes |

**Email payload allow-list (FR-042):**
- the reference number
- the event label
- the category name
- the status label
- the deep link `${APP_ORIGIN}/tickets/:ref`

Subject, description, message bodies, names of other people and attachments are **never** included.

**Delivery:** emails go through the outbox (R-12): retried with backoff, de-duplicated by
`(eventId, recipientId)`, and expired after 72 hours or once the ticket has closed, whichever comes
first. A failure never affects the triggering action (FR-043). In-app rows are written in the same
transaction, so they are always delivered.
