# BFP iSUPPORT — UI/UX Design Package

| | |
|---|---|
| **Status** | v1.0, **approved by PO 2026-11-25** (gate before `/speckit-plan` cleared; constitution §VI) |
| **Date** | 2026-11-23 |
| **Basis** | Approved UI/UX direction ([analysis §8](../project/initial-analysis.md)) · [Spec 001](../../specs/001-isupport-core/spec.md) |

## Contents

| # | Brief activity | Document |
|---|---|---|
| 1 | Design direction and visual identity | [design-system.md §1–3](design-system.md) |
| 2 | Design system and tokens | [design-system.md](design-system.md) |
| 3 | User journeys per role | [user-journeys.md](user-journeys.md) |
| 4 | Information architecture and navigation | [information-architecture.md §1–2](information-architecture.md) |
| 5 | Page layouts and screen hierarchy | [information-architecture.md §3–5](information-architecture.md) |
| 6 | Wireframes for major modules | [wireframes.md](wireframes.md) |
| 7 | High-fidelity interactive prototype | [Prototype](#prototype) below; sources in [`prototype/`](prototype/) |
| 8 | Reusable components and interaction patterns | [design-system.md §6–7](design-system.md) |
| 9 | Review against the functional spec | [Spec review](#spec-review) below |
| 10 | Wireframes **W17–W18** (role tabs; agent, team lead, triage and management dashboards; "View as table"), task T133. SLA tiles wait for US9; new `assignee` list filter; management figures cover tickets submitted in the period | Decided (PO decision 2026-12-03) |
| 10 | PO approval | [Decisions for the PO](#decisions-for-the-po) below |

## Prototype

**Canvas:** https://claude.ai/artifact/XZeXJ8FmZF2LWeUN7qrNgo (private until it is shared from its Share menu)

| Artboard | What you can try |
|---|---|
| Design system v0.1 | Colour, type, status and priority badges, buttons, form states, view states |
| Requester dashboard | "Waiting for your reply" section first; **Confirm fixed** closes a ticket and shows a toast; links into New ticket and ticket detail |
| New ticket + confirmation | Submit empty to see the **error summary** and field errors; choose a category to change the description prompts; choose Complaint to see the scope notice; a valid submit shows the confirmation with the reference number and routing |
| Ticket detail, requester (mobile 390 px) | Reply to the support question; the status changes from "Waiting for your reply" to "Being worked on" |
| Work queue (agent) | Switch between the *Assigned to me* and *My team* tabs; filter to High and Critical; SLA column sorted by due time |
| Ticket detail, staff | The composer **starts in Internal note** (amber); switch to *Reply to requester*; "Wait for the requester's reply" moves the status to Pending User Response; **Mark resolved** opens a dialog that requires a summary; change priority |

All names, numbers and figures are sample data. The prototype checks layout, wording and flow. It is
not production code, and the frontend will be built on the planned stack.

## Spec review

Each approved requirement that has a UI surface is mapped to where the design handles it.

| Requirement | Covered in | Result |
|---|---|---|
| FR-001/002 submit with category, system, subject, description, attachments | W1, NewTicket artboard | ✓ |
| FR-003 complaint scope notice | W1, NewTicket (Complaint selected) | ✓ |
| FR-004 reference number shown on submit | W2, NewTicket confirmation | ✓ (format `ISP-YYYY-NNNNNN` decided) |
| FR-005/006 attachment limits and privacy notice | W1, design-system §7.2 | ✓ |
| FR-007 requester list, filter and search | IA S04, RequesterDashboard | ✓ |
| FR-008 complete history | ActivityTimeline (staff and requester) | ✓ |
| FR-020/023 triage queue, auto-routing visible | IA §4.3, J5, staff header "Auto-routed" | ✓ (triage artboard not drawn; uses the shared TicketList) |
| FR-022 reassign and escalate | Staff side panel, W13 | ✓ |
| FR-024 duplicates and bulk reject | J5, W5 note | ✓ |
| FR-030/031 lifecycle and role-based actions | IA §4.1 action table, TicketStaff | ✓ |
| FR-032 reopen with reason | J3, RequesterDashboard "Still a problem" | ✓ |
| FR-035 auto-close notice | RequesterDashboard, resolve dialog wording | ✓ |
| FR-040–044 notifications and bell | IA §2.3, top bar | ✓ (notification centre not drawn) |
| FR-041 internal notes never reach requester | Composer modes, amber styling, requester view has no notes | ✓ |
| FR-050 role dashboards, figures link to lists | IA §3 (5 variants), RequesterDashboard | ✓ (only the requester variant is drawn) |
| FR-064 bulk import | W6, J8 | ✓ |
| FR-065/065a/065b sign-in, reset, MFA | IA S01 | ◐ Screens not drawn yet; standard pattern |
| FR-069 visibility (requester sees the team, not individuals) | IA §4.1, mobile artboard | ✓ (individual name hidden: decided, FR-069a) |
| FR-070/071 SLA indicators | design-system §6.3, WorkQueue, side panel | ✓ |
| FR-080–083 accessibility, responsive, states, consistent badges | design-system §6–9, all artboards | ✓ (formal audit at implementation) |

**Not yet designed (deliberately, lower priority or standard patterns):** sign-in screens, triage bulk
bar, notification centre, team lead, triage and management dashboards (layouts are specified in IA §3),
admin office tree, reports (P2), knowledge base (P3). These follow the same components and get drawn in
the feature that implements them, before coding, per constitution §VI.

## Decisions for the PO

| # | Decision | Status |
|---|---|---|
| 1 | Design system v0.1: palette, Public Sans, status and priority mapping | Decided (PO decision 2026-11-25) |
| 2 | The staff composer starts in **Internal note** | Decided (PO decision 2026-11-23) |
| 3 | Requesters see the **support team name only**, not the agent | Decided (PO decision 2026-11-23) |
| 4 | Reference number format **`ISP-YYYY-NNNNNN`** (Bureau-wide annual sequence) | Decided (PO decision 2026-11-23) |
| 5 | **Single-page** New ticket form, in 3 sections | Decided (PO decision 2026-11-23) |
| 6 | Wireframes **W8–W12** (S01 sign-in/MFA/reset, S09 profile, S11 office tree, S12 teams/systems/categories, S13 settings), task T049 | Decided (PO decision 2026-12-01) |
| 7 | Wireframes **W13–W14** (assign, reassign, escalate, reclassify, reject or duplicate dialogs; triage bulk bar and per-item results; "This ticket changed"), task T092. The reject note is required for "Other"; the assignee list shows open-ticket counts | Decided (PO decision 2026-12-03) |
| 8 | Wireframe **W15** (notification bell, notification centre S08, minimal email layout), task T117 | Decided (PO decision 2026-12-03) |
| 9 | Wireframe **W16** (audit log S14: filters, required date range, before/after drawer, office scoping), task T128. Bureau-wide entries (no office) are visible to NHQ-level users only | Decided (PO decision 2026-12-03) |
