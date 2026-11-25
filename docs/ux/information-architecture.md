# BFP iSUPPORT — Information Architecture & Navigation

| | |
|---|---|
| **Status** | v1.0, approved by PO 2026-11-25 |
| **Date** | 2026-11-23 |
| **Implements** | Analysis §8.2–8.4 (approved) · Spec user stories 1–13 · FR-050, FR-052, FR-069, FR-081 |

---

## 1. Sitemap

Routes are written as user-facing URLs. The final paths are set in `/speckit-plan`. **P1** means MVP;
**P2** and **P3** follow the spec's priorities.

```
/sign-in                         Sign in                                   P1  public
/forgot-password                 Request reset link                        P1  public
/reset-password/:token           Set new password                          P1  public
/change-password                 Forced first-sign-in change               P1
/                                Dashboard (role-specific, §3)             P1
/tickets/new                     New ticket                                P1
/tickets/new/submitted/:ref      Submission confirmation                   P1
/my-tickets                      My tickets (as requester)                 P1
/tickets/:ref                    Ticket detail (view depends on role)      P1
/queue                           Work queue (me / my team)                 P1  agent, team lead
/triage                          Triage queue (unrouted / needs review)    P1  triage, team lead
/tickets                         All tickets in my scope (search)          P1  staff, management
/reports                         Reports hub                               P2  team lead, admin, management
/reports/:report                 Individual report                         P2
/help                            Help, FAQ, how to write a good ticket     P1 (static) / P3 (knowledge base)
/help/articles/:slug             Knowledge article                         P3
/notifications                   Notification centre                       P1
/profile                         My profile, password, notification prefs  P1 (prefs P2)
/admin/users                     Users (list, create, bulk import)         P1  admin
/admin/users/:id                 User detail / edit / roles                P1  admin
/admin/offices                   Office hierarchy (tree)                   P1  admin
/admin/teams                     Support teams                             P1  admin
/admin/systems                   System catalog                            P1  admin
/admin/categories                Categories & handling types               P1  admin
/admin/settings                  Priorities, auto-close, attachments, SLA, holidays   P1 (SLA P2)
/admin/audit                     Audit log                                 P1  admin, auditor
```

Pages outside a user's role return a "not found" page, matching the server's 404 behaviour (FR-063).

---

## 2. Navigation model

### 2.1 App shell

```
┌───────────────────────────────────────────────────────────────────────────────┐
│ [≡] [BFP seal] iSUPPORT      [ Search ticket no. or subject…  ]   [?] [🔔3] [JD▾] │ ← top bar (navy-900)
├━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┤ ← 3 px brand-red rule
│ SIDEBAR       │  Breadcrumbs › Here                                            │
│ (navy-900)    │  Page title                                 [Secondary] [Primary]│ ← PageHeader
│               │ ─────────────────────────────────────────────────────────────── │
│ [+ New ticket]│                                                                 │
│               │  main content                                                   │
│ Dashboard     │                                                                 │
│ My tickets    │                                                                 │
│ ── WORK ──    │                                                                 │
│ Work queue 12 │                                                                 │
│ Triage      4 │                                                                 │
│ All tickets   │                                                                 │
│ ── INSIGHT ── │                                                                 │
│ Reports       │                                                                 │
│ ── ADMIN ──   │                                                                 │
│ Users …       │                                                                 │
│               │                                                                 │
│ Help          │                                                                 │
└───────────────┴─────────────────────────────────────────────────────────────────┘
```

- **Desktop (≥ 1024):** fixed sidebar 248 px wide. The user can collapse it to a 64 px icon rail, and
  the choice is remembered per browser.
- **Tablet (768–1023):** icon rail by default, expanding over the content when needed.
- **Mobile (< 768):** the sidebar becomes a drawer opened from `≡`, and the search moves behind an icon.
  For requester-only users a **bottom tab bar** (Home, My tickets, **+ New**, Alerts) replaces the drawer
  for their four main destinations.
- Counts beside Work queue and Triage show the number of open items, with a text alternative for screen
  readers.
- **New ticket** is always the first item. Everyone is a potential requester, and it is the most important
  action in the system.

### 2.2 Navigation by role (union of the user's roles)

| Group | Item | Req | Agent | Lead | Triage | SysOwner | Admin | Mgmt/Audit |
|---|---|---|---|---|---|---|---|---|
| — | + New ticket | ● | ● | ● | ● | ● | ● | ● |
| — | Dashboard | ● | ● | ● | ● | ● | ● | ● |
| — | My tickets | ● | ● | ● | ● | ● | ● | ● |
| Work | Work queue | | ● | ● | | | | |
| Work | Triage | | | ● | ● | | | |
| Work | All tickets (scoped) | | ● | ● | ● | ● (own systems) | ● | ● (read) |
| Work | Decisions (P2) | | | | | ● | | |
| Insight | Reports (P2) | | | ● | | ● (own systems) | ● | ● |
| Admin | Users, Offices, Teams, Systems, Categories, Settings | | | | | | ● | |
| Admin | Audit log | | | | | | ● | ● (auditor) |
| — | Help, Notifications, Profile | ● | ● | ● | ● | ● | ● | ● |

A user who is **only** a requester sees the simplified shell: Dashboard, My tickets, New ticket,
Notifications and Help, with no group headings.

### 2.3 Global elements
- **Global search** (staff): exact reference number goes straight to the ticket; otherwise the user goes
  to All tickets with the query applied. Requesters searching are taken to My tickets with the query.
- **Notifications bell:** a dropdown with the latest 10 entries, "Mark all read", and "View all" leading to
  `/notifications`.
- **User menu:** name, rank and office; My profile; Change password; Sign out.
- **Breadcrumbs** on every page below the top level, such as "All tickets › ISP-2026-000123".

---

## 3. Dashboard layouts (US-8, FR-050)

Every figure links to the matching filtered list. A user with several roles sees **tabs** for each
dashboard, defaulting to their most operational role.

### 3.1 Requester
```
Good afternoon, FO2 Dela Cruz                                     [+ New ticket]
┌─ ⚠ Waiting for your reply (2) ───────────────────────────────────────────────┐
│ ISP-2026-000118  FIIS: cannot upload scene photos      Asked 3h ago  [Reply] │
│ ISP-2026-000102  Payroll portal login loop             Asked 2d ago  [Reply] │
└──────────────────────────────────────────────────────────────────────────────┘
┌ Open 4 ┐ ┌ Resolved, please confirm 1 ┐ ┌ Closed this year 9 ┐
My open tickets (status badges, last update)                       [View all]
Resolved: please confirm  → [Confirm fixed] [Still a problem]
```

### 3.2 Support agent
```
┌ Assigned to me 12 ┐ ┌ Due today 3 ┐ ┌ Overdue 1 ┐ ┌ Waiting on requester 4 ┐
My queue (table: ref, subject, system, priority, status, SLA, updated)  sorted by SLA due
Recently updated by requesters (new replies)
```

### 3.3 Team lead
```
┌ Team open 37 ┐ ┌ Unassigned in team 5 ┐ ┌ At risk 4 ┐ ┌ Breached 2 ┐
Workload by member (horizontal bars: open count per agent, split by priority)
Unassigned team tickets (quick-assign inline)
Aging: open tickets by age band (0–1d, 1–3d, 3–7d, >7d)
```

### 3.4 Triage officer
```
┌ Needs triage 4 ┐ ┌ Oldest waiting 3h 10m ┐ ┌ Received today 41 ┐
Needs triage (tickets with no default team, or flagged for review)  [Open triage queue]
Today's intake by system and by category (two small bar charts plus a table)
```

### 3.5 Admin and management
```
Period: [This month ▾]  Scope: [All regions ▾]
┌ New 1,284 ┐ ┌ Closed 1,190 ┐ ┌ Median 1st response 2h 05m ┐ ┌ Median resolution 1d 4h ┐
Volume trend (line: new vs closed per week)
Top systems by ticket count (bar) · Top categories (bar) · Breaches by team (table)
```

Charts always have a "View as table" alternative, for accessibility and for export.

---

## 4. Screen hierarchy and key page layouts

### 4.1 Ticket detail (most important staff screen)
- **Desktop:** two columns. The main column is about 2/3: header, description, activity timeline,
  composer. The side panel is about 1/3: properties and actions, and it scrolls independently.
- **Mobile:** a single column with the header, then a collapsible "Details" section (side-panel content),
  then the timeline. The composer is a sticky bottom bar that expands on tap.
- The **primary action** depends on status and role:

| Status | Agent primary action | Requester primary action |
|---|---|---|
| Assigned | Start work | — |
| In Progress | Reply / Mark resolved | Reply |
| Pending User Response | — (shows "Waiting on requester since …") | **Reply** |
| Resolved | — | **Confirm fixed** / Still a problem |
| Closed / Rejected | — (read-only banner) | Create related ticket |

- The requester's view has **no** side-panel editing, no internal notes, and no assignee name, only
  "Support team: ICT Systems Team". Showing the team rather than the individual protects staff from
  direct contact and keeps work accountable to the team. (PO decision 2026-11-23)

### 4.2 New ticket (single page, progressive)
Three titled sections on one page, with no multi-step wizard. That keeps it to one scroll, and the review
happens on the same page.
1. **What is this about?** Category (radio cards with one-line descriptions) and affected system
   (searchable combobox, with "I'm not sure" allowed, which routes to triage).
2. **Describe it.** Subject (max 120 characters) and description, with a prompt template that depends on
   the category. For a bug: *What were you doing? / What happened? / What did you expect? / When did it
   start?*
3. **Attachments (optional).** FileUpload, with the privacy notice directly above it (FR-006).

Then [Submit ticket], which leads to a confirmation page: the reference number large and copyable,
"What happens next" (3 steps), a link to view the ticket, and "Submit another".
P3: matching knowledge-base articles appear beside the description as the user types.

### 4.3 Work queue, triage, all tickets
All three share **one TicketList view** with different preset filters and columns, not three separate
components:

| View | Preset | Extra |
|---|---|---|
| Work queue | Assignee = me (tab: My team) and not closed | SLA column, sorted by due |
| Triage | No team, or flagged for review | Bulk select: assign team, set priority, reject, mark duplicate |
| All tickets | Everything in scope | Full filter set, export (P2) |

### 4.4 Administration
A standard **list → detail** pattern: list page (DataTable, search, "+ Add") → detail page (sectioned form
with a sticky save bar showing "Unsaved changes", and audit history at the bottom).

- **Offices** use a **tree view** (NHQ → Region → District/Province → Station) with a detail pane.
- **Users** has **Bulk import**: download a CSV template → upload → validation preview (valid and invalid
  rows, a reason for each) → import valid rows → downloadable result report.

---

## 5. Screen inventory (traceability)

| # | Screen | Stories | Priority |
|---|---|---|---|
| S01 | Sign in / forgot / reset / forced change | US-6, FR-065, FR-065a/b | P1 |
| S02 | Dashboard (5 role variants) | US-8 | P1 |
| S03 | New ticket + confirmation | US-1 | P1 |
| S04 | My tickets | US-1 | P1 |
| S05 | Ticket detail (requester view) | US-1, US-3, US-4 | P1 |
| S06 | Ticket detail (staff view) | US-2, US-3, US-4, US-11 | P1 |
| S07 | Ticket list (queue / triage / all) | US-2, US-3 | P1 |
| S08 | Notification centre + bell | US-5 | P1 |
| S09 | Profile & password | US-6 | P1 |
| S10 | Admin: users (+ bulk import) | US-6 | P1 |
| S11 | Admin: offices tree | US-6 | P1 |
| S12 | Admin: teams, systems, categories | US-6 | P1 |
| S13 | Admin: settings (incl. holidays, SLA) | US-4, US-9 | P1 / P2 |
| S14 | Audit log | US-7 | P1 |
| S15 | Reports hub + reports | US-10 | P2 |
| S16 | Help / knowledge base | US-13 | P1 static / P3 |
| S17 | Not found / no access / error / maintenance | FR-063, FR-082 | P1 |
