# BFP iSUPPORT — Wireframes (low fidelity)

| | |
|---|---|
| **Status** | v1.0, approved by PO 2026-11-25 |
| **Date** | 2026-11-23 |
| **Companion** | Interactive high-fidelity prototype (canvas link in the [README](README.md#prototype)); sources in [`prototype/`](prototype/) |

These wireframes show structure and hierarchy only. Colour, type and component detail come from
[design-system.md](design-system.md). Dashboards are in [information-architecture.md §3](information-architecture.md#3-dashboard-layouts-us-8-fr-050).

---

## W1. New ticket (S03), desktop

```
Dashboard › New ticket
New ticket
Tell us what's wrong or what you'd like improved. Fields marked (required) must be filled in.

┌─ 1  What is this about? ──────────────────────────────────────────────────────┐
│ Type of concern (required)                                                    │
│ ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐ ┌───────────────┐ │
│ │◉ Bug / Error    │ │○ Technical issue│ │○ Feature request│ │○ Enhancement  │ │
│ │Something shows  │ │Can't access,    │ │A new capability │ │Improve what   │ │
│ │an error or is   │ │slow, not loading│ │you need         │ │exists         │ │
│ │wrong            │ │                 │ │                 │ │               │ │
│ └─────────────────┘ └─────────────────┘ └─────────────────┘ └───────────────┘ │
│ ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐ ┌───────────────┐ │
│ │○ Complaint      │ │○ Suggestion     │ │○ Inquiry        │ │○ Other        │ │
│ └─────────────────┘ └─────────────────┘ └─────────────────┘ └───────────────┘ │
│ ⓘ Complaints are about ICT systems and support only. For personnel concerns,  │
│   use your office's grievance channel.                                        │
│                                                                               │
│ Affected system (required)                                                    │
│ [ Search: FIIS, Payroll, e-Leave…                                   ▾]       │
│  □ I'm not sure which system                                                  │
└───────────────────────────────────────────────────────────────────────────────┘
┌─ 2  Describe it ──────────────────────────────────────────────────────────────┐
│ Subject (required)                                               0/120        │
│ [                                                                         ]   │
│ Description (required)                                                        │
│ Helpful details: What were you doing? What happened? What did you expect?     │
│ When did it start?                                                            │
│ [                                                                         ]   │
│ [                                                                         ]   │
└───────────────────────────────────────────────────────────────────────────────┘
┌─ 3  Attachments (optional) ───────────────────────────────────────────────────┐
│ ⚠ Do not include passwords. Blur or crop personal information in screenshots  │
│   where possible.                                                             │
│ ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐ │
│   Drag files here or [Choose files]                                           │
│ │ Images, PDF, Office documents, .txt · up to 10 MB each · up to 5 files    │ │
│ └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘ │
│ 🖼 error-screen.png   412 KB   ━━━━━━━━━━ done                         [✕]    │
└───────────────────────────────────────────────────────────────────────────────┘
By submitting you agree to the iSUPPORT privacy notice (link).
                                                     [Cancel]  [Submit ticket]
```

On mobile the category cards become a single-column radio list, and **Submit ticket** is a full-width
sticky bottom button.

## W2. Submission confirmation (S03)

```
            ✓  Ticket submitted
            Your reference number is
            ISP-2026-000123   [Copy]
            Keep this number. Support may ask for it.

            What happens next
            1  Your ticket goes to the ICT Systems Team.
            2  You'll be notified here and by email when there's an update.
            3  If support needs more information, you'll see "Waiting for your reply".

            [View ticket]   [Submit another]   [Back to dashboard]
```

## W3. Ticket detail, staff view (S06), desktop

```
All tickets › ISP-2026-000123
ISP-2026-000123 [⧉]                                      [Start work ▸] [⋯ More]
FIIS: cannot upload scene photos
[● In Progress] [▲ High]  Submitted 23 Nov 2026 by FO2 A. Dela Cruz · Updated 2h ago
─────────────────────────────────────────────────────────┬──────────────────────────
DESCRIPTION                                              │ DETAILS
When I upload photos to a case, the page shows …         │ Requester   FO2 Ana Dela Cruz
🖼 error-screen.png  🖼 console.png                       │             Quezon City FS, NCR
                                                         │ System      FIIS          [✎]
ACTIVITY   [All] [Messages] [History]                    │ Category    Bug / Error   [✎]
┌──────────────────────────────────────────────────────┐ │ Priority    [▲ High    ▾]
│ 💬 FO2 Ana Dela Cruz · Requester · 2h ago             │ │ Team        [ICT Systems▾]
│ It happens with every photo above 5 MB.              │ │ Assignee    [M. Santos  ▾]
└──────────────────────────────────────────────────────┘ │ ─────────────────────────
┌ 🔒 INTERNAL · not visible to requester ──────────────┐ │ SLA (P2)
│ Engr. Mark Santos · 3h ago                           │ │ 1st response  ✓ met
│ Reproduced on staging; storage quota hit.            │ │ Resolution    Due in 6h
└──────────────────────────────────────────────────────┘ │ ─────────────────────────
  ○ Status changed Assigned → In Progress · M. Santos    │ LINKED TICKETS
  ○ Assigned to ICT Systems Team (auto-routed)           │ + Link ticket
┌──────────────────────────────────────────────────────┐ │ ─────────────────────────
│ [ Reply to requester | 🔒 Internal note ]             │ │ Reassign · Escalate ·
│ [                                                   ] │ │ Mark resolved · Reject
│ 📎 Attach   □ Waiting for requester's reply  [Send ▸] │ │
└──────────────────────────────────────────────────────┘ │
─────────────────────────────────────────────────────────┴──────────────────────────
```

## W4. Ticket detail, requester view (S05), mobile

```
┌─────────────────────────────┐
│ ≡  iSUPPORT           🔔 2  │
├━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┤
│ ‹ My tickets                │
│ ISP-2026-000123  ⧉          │
│ FIIS: cannot upload scene   │
│ photos                      │
│ [? Waiting for your reply]  │
│ Support team: ICT Systems   │
│ ┌─────────────────────────┐ │
│ │ ⚠ Support asked you a   │ │
│ │ question. Reply below.  │ │
│ └─────────────────────────┘ │
│ ▸ Details                   │
│ ACTIVITY                    │
│ ┌─────────────────────────┐ │
│ │ ICT Systems Team · 1h   │ │
│ │ Which browser are you   │ │
│ │ using?                  │ │
│ └─────────────────────────┘ │
│ ○ Status: Waiting for your  │
│   reply                     │
│ ┌─────────────────────────┐ │
│ │ You · 2h                │ │
│ │ It happens with every … │ │
│ └─────────────────────────┘ │
├─────────────────────────────┤
│ [Write a reply…      ] [📎] │
│ [       Send reply        ] │
└─────────────────────────────┘
```

## W5. Ticket list: work queue / triage / all tickets (S07)

**Desktop**
```
Work queue                                                           [+ New ticket]
[ Assigned to me (12) | My team (37) ]
[🔍 Search ref, subject, requester ] [Status ▾] [Priority ▾] [System ▾] [More filters]
Active: (Status: not closed ✕) (Priority: High+ ✕)  Clear all
┌──┬────────────────┬──────────────────────────┬─────────┬────────┬──────────┬─────────┬────────┐
│□ │ Reference      │ Subject                  │ System  │Priority│ Status   │ SLA     │ Updated│
├──┼────────────────┼──────────────────────────┼─────────┼────────┼──────────┼─────────┼────────┤
│□ │ ISP-2026-000123│ FIIS: cannot upload…     │ FIIS    │ ▲ High │● In Prog.│ ⏱ 6h   │ 2h ago │
│□ │ ISP-2026-000119│ Payroll login loop       │ Payroll │ ⚠ Crit.│● Assigned│ ⏰ 45m  │ 10m ago│
└──┴────────────────┴──────────────────────────┴─────────┴────────┴──────────┴─────────┴────────┘
Showing 1–25 of 37                                          [‹] 1 2 [›]   Rows: [25▾]
```
The checkbox column and the bulk bar appear only in **Triage**.

**Mobile**: each row becomes a card:
```
┌─────────────────────────────┐
│ ISP-2026-000123      2h ago │
│ FIIS: cannot upload scene…  │
│ [● In Progress] [▲ High]    │
│ FIIS · ⏱ Due in 6h          │
└─────────────────────────────┘
```

## W6. Admin: users, bulk import (S10)

```
Users › Bulk import
Step 1  Download the [CSV template]. Columns: last name, first name, rank, office code, email, roles
Step 2  Upload the completed file   [Choose CSV]
Step 3  Review
┌ ✓ 48 rows ready to import ┐ ┌ ✕ 2 rows have problems ┐
Rows with problems
│ Row 12 │ Juan Reyes   │ Office code "NCR-QC9" not found              │
│ Row 31 │ Liza Ramos   │ Email already used by another account        │
                    [Download problem report]  [Cancel]  [Import 48 users]
```

## W7. System states (S17), applied in every module

```
EMPTY                              ERROR                               NOT FOUND
   🎫                                 ⚠                                   🔍
No tickets yet                     We couldn't load your tickets.      This page or ticket doesn't
When you report a concern,         Check your connection and try       exist, or you don't have
it'll appear here.                 again.                              access to it.
[+ New ticket]                     [Try again]   Ref: ERR-7F3A        [Go to dashboard]
```

Loading uses skeletons shaped like the final content: grey bars in table rows, card outlines.
