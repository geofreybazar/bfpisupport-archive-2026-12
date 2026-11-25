# BFP iSUPPORT — User Journeys

| | |
|---|---|
| **Status** | v1.0, approved by PO 2026-11-25 |
| **Date** | 2026-11-23 |
| **Implements** | Spec user stories 1–11 · lifecycle FR-030/031 |

Each journey lists the steps, the screen used (IDs from [information-architecture.md](information-architecture.md#5-screen-inventory-traceability)),
the system's response, and the **UX risks** the design must handle. The click counts are targets that
usability testing will verify (SC-001).

---

## J1. Requester reports a problem (US-1). Target: under 3 minutes, 1 page plus submit

**Persona:** FO2 Ana Dela Cruz, an investigator at a city fire station. She uses FIIS daily on a
station laptop and her phone, is not technical, and is usually busy.

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Signs in (or is already signed in) | S01 | Lands on the requester dashboard |
| 2 | Clicks **+ New ticket** (sidebar, dashboard or mobile tab bar) | S03 | Form opens; category cards visible |
| 3 | Chooses "System Bug / Error" and the system "FIIS" | S03 | The description area shows the bug prompts. If FIIS has a default team, the ticket will route there (FR-023) |
| 4 | Types a subject and description | S03 | Live character count; draft kept locally if she navigates away |
| 5 | Attaches 2 screenshots | S03 | Each file shows progress and is validated for type and size |
| 6 | **Submit ticket** | S03 | Validation runs; on success the confirmation page shows `ISP-2026-000123`, what happens next, and a link to the ticket. In-app and email "received" notifications are sent |

**UX risks and mitigations**
- She doesn't know which category fits. Each card carries a one-line example, and a wrong choice is
  harmless because triage can correct it.
- She doesn't know the system's name. The combobox searches by acronym and full name, and "I'm not sure"
  is an option.
- Screenshots contain personal data. The privacy notice sits directly above the upload area.
- The upload fails on a weak connection. Per-file retry, and her text is kept.

## J2. Requester replies to a question (US-3)

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Gets an email or in-app notice: "Support needs more information on ISP-2026-000123" | S08 | The link deep-links to the ticket (after sign-in if needed) |
| 2 | Sees the amber banner "Waiting for your reply" and the agent's question highlighted | S05 | The composer is focused |
| 3 | Writes a reply, optionally attaches a file, clicks **Send reply** | S05 | The ticket returns to *In Progress*; the agent is notified; toast "Reply sent" |

**Risk:** she doesn't notice the request. Mitigations: the "Waiting for your reply" section at the top of
her dashboard, a reminder before auto-close (FR-035), and a mobile-friendly email.

## J3. Requester confirms or reopens (US-4)

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Notified "Your ticket was resolved" with the resolution summary | S08 → S05 | Shows the summary and two buttons |
| 2a | **Confirm fixed** | S05 | Status *Closed*. P3: optional 1–5 rating |
| 2b | **Still a problem** opens a dialog asking "What is still wrong?" (required) | S05 | Status back to *In Progress*; reopen counted; the agent is notified |
| 2c | Does nothing for 7 days | — | Auto-closed with a note in the history |

## J4. Agent works a ticket (US-3)

**Persona:** Engr. Mark Santos, NHQ ICT Systems Team. He handles 10–20 open tickets and works at a
desktop with two monitors.

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Opens the **Work queue**, sorted by SLA due | S07 | Highest risk first |
| 2 | Opens a ticket and clicks **Start work** | S06 | *In Progress*; first-response time is recorded only when the requester sees an action (FR-033) |
| 3 | Adds an **Internal note** ("Reproduced on staging; likely storage quota") | S06 | Amber note, not visible to the requester |
| 4 | Switches to **Reply to requester**, asks a question, ticks "Waiting for requester's reply" | S06 | *Pending User Response*; the SLA clock pauses; the requester is notified |
| 5 | The requester replies, and the agent is notified | S08 → S06 | Back to *In Progress* |
| 6 | **Mark resolved**: a dialog asks for the resolution summary (required) | S06 | *Resolved*; the requester is notified |

**Keyboard target:** an agent can reply and change status without the mouse. Shortcuts are P2 and must
be discoverable (`?` shows the list) and must not conflict with screen readers.

**Risk:** an internal note gets posted as a public reply. Mitigation: the composer mode is set explicitly,
the internal mode uses the amber treatment, and the button label differs. The composer starts in
*Internal note* mode on staff views (PO decision 2026-11-23).

## J5. Triage officer handles tickets that weren't routed (US-2)

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Opens **Triage** (badge count) | S07 | Lists tickets with no default team or flagged for review |
| 2 | Opens one, sets the system and category, sets priority, assigns a team | S06 | Moved to the team's queue; *Assigned*; the team is notified |
| 3 | Selects 3 duplicates and chooses **Bulk: mark as duplicate of…**, then picks the original | S07 | A confirm dialog, then *Rejected (Duplicate)* with a link; each requester is notified with the original's reference |

## J6. Team lead balances workload and handles an escalation (US-3, US-9)

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | The dashboard shows "At risk 4 / Breached 2" | S02 | Card links to the filtered list |
| 2 | Opens a breached ticket, **Reassign** to a less-loaded agent with a reason | S06 | History records it; the new assignee is notified |
| 3 | Optionally **Escalates**, raising priority or moving the ticket to a higher-tier team, with a reason | S06 | Recorded; notified |

## J7. System owner decides on a feature request (US-11, P2)

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | Opens **Decisions**: request-type tickets for their systems | S07 | Lists open requests |
| 2 | Opens one and chooses **Approve / Defer / Decline** with a required rationale | S06 | *Resolved* with the decision; the requester sees it in plain language |

## J8. Administrator onboards a station's personnel (US-6)

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | **Users → Bulk import** and downloads the CSV template | S10 | Template with column notes |
| 2 | Uploads the filled CSV | S10 | Preview: 48 valid and 2 invalid rows (for example "office code not found"), with reasons |
| 3 | **Import 48 users** | S10 | Accounts created; a result report can be downloaded; audited. Users get credentials through the agreed channel and must change their password at first sign-in |

## J9. Auditor investigates an access question (US-7)

| # | Step | Screen | System response |
|---|---|---|---|
| 1 | **Audit log**, filtered by actor, action "Attachment downloaded" and a date range | S14 | Matching entries |
| 2 | Opens an entry | S14 | Actor, time, action, target, before/after values. Read-only |

---

## Cross-journey rules
1. Every notification deep-links to the exact place where action is needed.
2. After any change of status, the next sensible action is the primary button.
3. No journey ends without visible confirmation: a toast, a banner or a confirmation page.
4. A user is never shown an action they can't perform. If an action is temporarily unavailable, the
   button is shown disabled with a reason.
