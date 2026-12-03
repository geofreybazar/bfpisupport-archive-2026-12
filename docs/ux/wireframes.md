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

---

## W8. Sign in, MFA, forgot and reset password, forced change (S01) · approved by PO 2026-12-01 (T049)

Unauthenticated pages use a centred card on the slate-50 page, with the navy header and brand rule but no
navigation. They work at 320 px and allow paste and password managers (WCAG 3.3.8).

```
┌───────────────────────────────────────────────┐
│ ▬▬▬ (navy header, 3px red rule) iSUPPORT      │
└───────────────────────────────────────────────┘
          ┌─ Sign in to iSUPPORT ──────────────┐
          │ Bureau of Fire Protection           │
          │ Official email (required)           │
          │ [ juan.cruz@bfp.gov.ph            ] │
          │ Password (required)      [Show]     │
          │ [ ••••••••••••                    ] │
          │                     Forgot password?│
          │ [          Sign in           ]      │
          │ ⓘ For BFP personnel. Accounts are   │
          │   created by your administrator.    │
          └─────────────────────────────────────┘
```
- **Wrong email or password:** an error summary at the top reads "The email or password is incorrect." The
  same message is used for unknown accounts (FR-065a).
- **Locked:** "This account is locked for 15 minutes after too many attempts. Try again at 2:45 PM, or ask
  your administrator to unlock it."
- **Rate limited:** "Too many attempts from this device. Wait a minute and try again."

**MFA challenge (administrators, FR-065b)**, shown after a correct password:
```
          ┌─ Enter your verification code ──────┐
          │ Open your authenticator app and      │
          │ enter the 6-digit code.              │
          │ Code (required) [ 123 456 ]          │
          │ [          Verify            ]       │
          │ Lost your device? [Use a recovery code]
          └──────────────────────────────────────┘
```
An administrator who must use MFA but has not set it up is sent to **MFA enrolment** (W9) before anything else.

**Forgot password** → "Enter your official email. If an account exists, we'll send a link valid for 30
minutes." After submit the page always shows the same confirmation, whether or not the account exists.

**Set or reset password** (from the email link; also the first-time "set your password" link):
```
          ┌─ Set a new password ────────────────┐
          │ New password (required)    [Show]    │
          │ [                                  ] │
          │ ✓ At least 12 characters             │
          │ ✓ Not a common password              │
          │ Tip: a few unrelated words work well.│
          │ Confirm new password (required)      │
          │ [                                  ] │
          │ [       Save password        ]       │
          └──────────────────────────────────────┘
```
An expired or used link shows "This link has expired. [Request a new link]".

**Forced change** (first sign-in, or after an administrator reset): the same form with a *Current password*
field and the line "You need to choose a new password before you continue." Navigation is hidden.

## W9. Profile, change password, MFA enrolment (S09) · approved by PO 2026-12-01 (T049)

```
Dashboard › My profile
My profile
┌─ Details ───────────────────────────────────┐  ┌─ Security ───────────────────────────┐
│ Name        FO2 Juan D. Cruz                │  │ Password   Changed 3 Nov 2026        │
│ Office      City Fire Station 1-A-1         │  │            [Change password]         │
│ Email       juan.cruz@bfp.gov.ph            │  │ Two-step verification                 │
│ Contact     0917 123 4567                   │  │  ● On since 3 Nov 2026               │
│ Roles       Requester, Support Agent        │  │  (or) ○ Off  [Set up]                │
│ ⓘ To correct these details, contact your    │  │ Signed-in devices: [Sign out of all  │
│   administrator.                            │  │   other devices]                     │
└─────────────────────────────────────────────┘  └──────────────────────────────────────┘
```
Profile details are read-only for users (administrators correct them; DPO process, spec Assumptions).

**MFA enrolment** (dialog, 3 steps):
```
1 Scan this code with an authenticator app      2 Enter the 6-digit code       3 Save your recovery codes
  ┌────────┐  Can't scan? Enter this key:          [ 123 456 ] [Verify]         ┌──────────────────────┐
  │ QR     │  JBSW Y3DP EHPK 3PXP [Copy]                                        │ 4F7K-2M9Q  8TZD-1QWE │
  └────────┘                                                                     │ … (10 codes)         │
                                                                                 └──────────────────────┘
                                                                     [Download] [Copy]  ☐ I saved them
                                                                                        [Finish]
```
Recovery codes are shown once. *Finish* is enabled only after "I saved them" is ticked.

## W10. Admin: office tree (S11) · approved by PO 2026-12-01 (T049)

```
Administration › Offices
Offices                                                      [+ Add office]
┌─ Tree ─────────────────────────┐ ┌─ Regional Office 1 ──────────────────────────────┐
│ [🔍 Find office or code      ] │ │ Code     R1            Level   Regional          │
│ ▾ BFP National Headquarters    │ │ Name     [ Regional Office 1                   ] │
│   ▾ Regional Office 1    ◀ sel │ │ Parent   BFP National Headquarters  [Move…]      │
│     ▸ District Office 1-A      │ │ Status   ● Active                                │
│   ▸ Regional Office 2          │ │ Units    ICT Section · Admin Section  [+ Add unit]│
│   ▸ …                          │ │ People   124 active users  [View users]          │
│ ☐ Show inactive                │ │ ───────────────────────────────────────────────── │
└────────────────────────────────┘ │ [Deactivate office]                               │
                                   │ ▸ History (audit)                                 │
                                   └──────────────────────────────── [Save changes] ───┘
```
- The tree is a keyboard-operable ARIA tree (arrow keys expand and collapse, Enter selects).
- **Move…** opens a dialog to pick the new parent; only valid parents (one level up) are offered. It warns
  that scope for every office and user beneath it changes.
- **Deactivate** is blocked while the office has active child offices or users, with the reason shown.
  Otherwise a ConfirmDialog asks first (FR-082).
- On mobile the tree and the detail pane stack; selecting an office opens its detail.

## W11. Admin: teams, systems, categories (S12) · approved by PO 2026-12-01 (T049)

All three use the IA §4.4 list → detail pattern with a sticky save bar and audit history.
```
Administration › Systems
Systems                                       [🔍 Search ] [Status ▾]      [+ Add system]
│ Name             │ Owner office        │ Default team        │ Status   │
│ FIIS             │ NHQ ICT Division    │ ICT Systems Team    │ ● Active │
│ e-Leave          │ NHQ HR Division     │ — (goes to Triage)  │ ● Active │
│ Legacy Payroll   │ NHQ Finance         │ Finance Apps Team   │ ○ Inactive│

Administration › Systems › FIIS
┌─ Details ─────────────────────────────────────────────────────────────────────┐
│ Name (required)            [ FIIS                                           ] │
│ Description                [ Fire Investigation and Suppression System      ] │
│ Owner office (required)    [ NHQ ICT Division                            ▾] │
│ Default support team       [ ICT Systems Team                            ▾] │
│   Empty means new tickets for this system go to the Triage queue.            │
│ Active                     [●]  Inactive systems can't be chosen on new tickets│
└───────────────────────────────────────────────────────────────────────────────┘
▸ History
                                           ┌ Unsaved changes  [Discard] [Save] ┐
```
- **Teams** detail: name, office, tier (1 Helpdesk, 2, 3), Team Lead (only members holding Team Lead), and a
  **Members** table with [+ Add member] (searchable people picker; only Support Agents and Team Leads).
- **Categories** detail: name, one-line description, handling type (Incident / Request / Inquiry), the
  description prompt shown on New ticket, "Show complaint notice", sort order, active.

## W12. Admin: settings (S13) · approved by PO 2026-12-01 (T049)

```
Administration › Settings
Settings
┌─ Ticket lifecycle ───────────────────────────────────────────────────────────┐
│ Close resolved tickets after            [  7 ] days                          │
│ Close tickets waiting for the requester [ 14 ] days                          │
│ Send a reminder before that             [  2 ] days                          │
│ Requesters can reopen within            [  7 ] days of resolution            │
│ Ticket submissions per person           [ 10 ] per hour                      │
└──────────────────────────────────────────────────────────────────────────────┘
┌─ Attachments ────────────────────────────────────────────────────────────────┐
│ Maximum file size [ 10 ] MB · per message [ 5 ] · per ticket [ 20 ]          │
│ Allowed types  ☑ PNG ☑ JPEG ☑ WebP ☑ PDF ☑ Word ☑ Excel ☑ PowerPoint ☑ TXT/LOG│
└──────────────────────────────────────────────────────────────────────────────┘
┌─ Sign-in security ───────────────────────────────────────────────────────────┐
│ Lock an account after [ 5 ] failed attempts for [ 15 ] minutes                │
│ Require two-step verification for administrators   [●]                       │
└──────────────────────────────────────────────────────────────────────────────┘
┌─ Priority definitions ───────────────────────────────────────────────────────┐
│ Low      [ Minor inconvenience; a workaround exists…                      ]  │
│ Medium / High / Critical  [ … ]                                              │
└──────────────────────────────────────────────────────────────────────────────┘
SLA targets and holidays (P2) are added here later (W19).
▸ History                                  ┌ Unsaved changes  [Discard] [Save] ┐
```
Each field shows its allowed range on error ("Enter a number from 1 to 365"). Turning off MFA for
administrators asks for confirmation.

## W13. Assign, reassign, escalate and reclassify dialogs (S06, S07) · approved by PO 2026-12-03 (T092)

All four are modal dialogs opened from the triage list row menu or the staff side panel (W3). Each sends
the ticket's `version`; if someone else changed the ticket first, W14c is shown instead of saving.

**Assign** (Triage Officer, Team Lead; ticket is Submitted)
```
Assign ISP-2026-000123                                                    [✕]
FIIS: cannot upload scene photos · Requester asked: ▲ High (advisory)
Team (required)            [ ICT Systems Team (Tier 1)                    ▾]
                           System default: ICT Systems Team
Assignee (optional)        [ Anyone in the team                           ▾]
                           Only members of the chosen team are listed, with open-ticket counts:
                           M. Santos (4) · R. Lim (7) · J. Cruz (2)
Priority (required)        ( ) Low  ( ) Medium  (●) High  ( ) Critical   ⓘ definitions
                                                       [Cancel]  [Assign ticket]
```
- Leaving the assignee empty puts the ticket in the team queue; the Team Lead picks it up.
- Priority definitions (W12) open in a tooltip beside the choices (FR-021).

**Reassign** (Triage Officer, Team Lead; Assigned, In Progress or Waiting)
```
Reassign ISP-2026-000123                                                  [✕]
Now: ICT Systems Team · M. Santos
Team                       [ ICT Systems Team                             ▾]
Assignee                   [ R. Lim                                        ▾]
Reason (required)          [ M. Santos is on leave until 15 Dec            ]  0/1000
                                                       [Cancel]  [Reassign]
```
At least the team or the assignee must change. The new assignee is notified; the requester still sees
the team name only (FR-069a).

**Escalate** (Assignee, Team Lead, Triage Officer; any open status)
```
Escalate ISP-2026-000123                                                  [✕]
Choose at least one:
☐ Raise priority to     [ Critical ▾ ]        (now High)
☐ Move to a higher tier [ Systems Tier 2 ▾ ]  (now Tier 1)
☐ Ask the Team Lead to take over
Reason (required)          [ Affects every station in NCR since 8 AM      ]  0/1000
                                                       [Cancel]  [Escalate]
```
Only higher priorities and higher-tier teams are offered. The error "Choose at least one" appears if none
is ticked.

**Reclassify** (Triage Officer, own-team Team Lead; any open status)
```
Change category or system · ISP-2026-000123                               [✕]
Category                   [ Technical Issue                              ▾]
System                     [ e-Leave                                      ▾]  (searchable)
ⓘ The requester sees the new category and system. The ticket keeps its team; use Reassign to move it.
                                                       [Cancel]  [Save changes]
```

## W14. Reject or mark duplicate, triage bulk bar, "This ticket changed" (S06, S07) · approved by PO 2026-12-03 (T092)

**a. Reject** (Triage Officer, Team Lead; Submitted or Assigned)
```
Reject ISP-2026-000140?                                                   [✕]
Reason (required)
(●) Duplicate of another ticket
    Original ticket (required)  [ ISP-2026-000123 ]  ✓ FIIS: cannot upload scene photos (In Progress)
( ) Out of scope (not an ICT system or support matter)
( ) Not enough information
( ) Spam or test
( ) Other
Note to the requester      [ This is already being fixed under ISP-2026-000123. ]  0/1000
                           Required for "Other"; optional otherwise.
⚠ The requester is told the reason and sees your note. A rejected ticket cannot be reopened;
  they can submit a new one.
                                                  [Cancel]  [Reject ticket]  (danger)
```
- The original is looked up as the reference is typed. It must be a ticket you can see, and not this one.
- Duplicate adds a link on both tickets; the original's timeline shows "Duplicate linked: ISP-2026-000140".

**b. Triage bulk bar** (Triage list only; appears when one or more rows are ticked)
```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ 12 selected  [Select all 37 on this filter]   [Assign team…] [Set priority…] [Reject…] │
│                                               [Clear selection]                        │
└──────────────────────────────────────────────────────────────────────────────────────┘
```
- At most 100 tickets per action; selecting more shows "Select up to 100 tickets at a time".
- **Assign team…** opens W13 Assign without the assignee field (team plus optional priority).
- **Reject…** opens W14a for all selected; "Duplicate" applies one original to every ticket (spam floods).
- On mobile the bar is a sticky bottom sheet with the count and an **Actions ▾** menu.

**Per-item results** (after a bulk action)
```
✓ 10 tickets rejected as duplicates of ISP-2026-000123.
⚠ 2 tickets were not changed:
  ISP-2026-000131  Someone else changed it a moment ago.
  ISP-2026-000135  It is already assigned, so it can't be rejected from here.
                                            [Select the 2 again]   [Done]
```
Successful items are saved together; failed ones stay selected so they can be reviewed (data-model §
State transitions).

**c. This ticket changed** (any action that hits a stale version, HTTP 409)
```
┌ ⚠ This ticket changed while you were working ──────────────────────────────┐
│ R. Lim assigned it to ICT Systems Team · 1 minute ago.                       │
│ Your change was not saved.            [Review the latest]   [Close]          │
└──────────────────────────────────────────────────────────────────────────────┘
```
Shown inside the open dialog; **Review the latest** reloads the ticket and keeps the dialog's inputs so
the user can decide whether to try again. Nothing is overwritten silently (edge case: concurrent edits).

## W15. Notification bell, notification centre (S08) and email layout · approved by PO 2026-12-03 (T117)

**a. Bell** (top bar, every page; polls every 60 s)
```
                                             [🔔 3]  ← badge: unread count, "9+" above 9
┌─ Notifications ───────────────────────── [Mark all read] ┐
│ ● ISP-2026-000123 · Support replied           2 min ago   │  ● = unread (bold, dot)
│   FIIS: cannot upload scene photos                         │
│ ● ISP-2026-000140 · Not accepted              1 h ago     │
│   ISP-2026-000119 · Resolved, please confirm  yesterday   │  read: normal weight
│ …  (latest 10)                                             │
│ ──────────────────────────────────────────────────────── │
│                         [View all notifications]          │
└──────────────────────────────────────────────────────────┘
```
- Opening an entry marks it read and goes to the ticket. The button's label includes the count for screen
  readers ("Notifications, 3 unread"); a polite live region announces a change in the count.
- Empty: "You're all caught up."

**b. Notification centre** `/notifications`
```
Dashboard › Notifications
Notifications                                         [Mark all read]
[ All | Unread (3) ]
TODAY
│ ● 2:15 PM  ISP-2026-000123  Support replied to your ticket                 │
│ ●10:02 AM  ISP-2026-000140  Your ticket was not accepted                   │
YESTERDAY
│   4:40 PM  ISP-2026-000119  Your ticket was resolved. Please confirm.      │
                                     Showing 1–25 of 41   [‹] 1 2 [›]
```
Grouped by day in Manila time; 25 per page; each row links to the ticket and is marked read on open.

**c. Email** (plain text plus a simple HTML version; minimal content only, FR-042)
```
Subject: [iSUPPORT] ISP-2026-000123: Support replied

BFP iSUPPORT

Ticket ISP-2026-000123 (System Bug / Error) has an update: Support replied.
Status: Being worked on

View the ticket: https://isupport.bfp.gov.ph/tickets/ISP-2026-000123

You are receiving this because you are involved in this ticket.
Do not reply to this email; replies are not read. Sign in to respond.
```
Never included: the ticket subject or description, message text, other people's names, attachments.
Account emails (set or reset password) use the same frame with the one-time link and its expiry.

## W16. Audit log (S14) · approved by PO 2026-12-03 (T128)

`/admin/audit`, for Administrators and Auditors, scoped to their office subtree.
```
Administration › Audit log
Audit log                                                              [Export CSV] (P2)
┌─ Filters ─────────────────────────────────────────────────────────────────────────────┐
│ From (required) [ 2026-11-03 ]  To (required) [ 2026-12-03 ]   (up to 366 days)        │
│ Action  [ Any action                ▾]   Person [ Search name or email          ]      │
│ Target  [ Any ▾ ] [ ID or reference   ]                    [Apply]  [Reset]            │
└───────────────────────────────────────────────────────────────────────────────────────┘
│ When (PHT)          │ Who                        │ Action               │ Target                    │
│ 3 Dec 2026, 2:15 PM │ FO2 J. Cruz · NHQ ICT      │ Ticket assigned      │ Ticket ISP-2026-000123  ▸ │
│ 3 Dec 2026, 2:02 PM │ (unknown · 3f9a…)          │ Sign-in failed       │ User —                  ▸ │
│ 3 Dec 2026, 1:40 PM │ Admin A. Reyes · NHQ       │ Setting changed      │ Setting ticket.reopen…  ▸ │
Showing 1–50 of 1,284                                              [‹] 1 2 3 … [›]
```
- The date range is required; the default is the last 30 days. Over 366 days shows "Choose a range of
  up to 366 days".
- Unknown-user sign-in failures show only the start of the email hash, never an address.

**Detail drawer** (opens from a row; a side sheet on desktop, full screen on mobile)
```
┌ Setting changed ───────────────────────────────── [✕] ┐
│ When       3 Dec 2026, 1:40:12 PM PHT                   │
│ Who        Admin A. Reyes (admin@bfp.gov.ph)            │
│ Target     Setting · ticket.reopenWindowDays            │
│ From IP    10.2.3.4        Request ID  9c1f…            │
│ ┌ Field ──────────┬ Before ───────┬ After ───────────┐ │
│ │ value           │ 7             │ 10               │ │
│ └─────────────────┴───────────────┴──────────────────┘ │
│ Only allow-listed fields are recorded; ticket text and  │
│ removed content are never in the audit log.             │
└────────────────────────────────────────────────────────┘
```
- Read only: there are no edit, delete or export-and-delete controls anywhere (US7 scenario 2).
- Scope: a regional auditor sees entries whose office is in their region. Entries with no office
  (Bureau-wide settings, catalog, unknown-user sign-ins) are visible only to NHQ-level users.

## W17. Dashboard shell, role tabs, agent and team lead dashboards (S02) · approved by PO 2026-12-03 (T133)

`/` for every signed-in user. **Every number is a link** to `/queue`, `/triage` or `/tickets` with the
exact filters that produced it, and the list's total always equals the number (FR-050, V14). Figures
respect office scope like the lists do (FR-052).

**Role tabs** (only for users with more than one dashboard; the tab is in the URL, `/?view=lead`)
```
Dashboard
[ My work ] [ My team ] [ Triage ] [ Overview ] [ My tickets ]        ← tablist, arrow keys move
```
- Order and default, most operational first: Agent (My work) › Team lead (My team) › Triage ›
  Management (Overview) › Requester (My tickets). Users with only one dashboard see no tabs.
- Every staff user can also raise tickets, so "My tickets" (the requester dashboard, IA §3.1) is the
  last tab for them; it comes first if they have a ticket waiting for their reply.

**Agent: "My work"**
```
┌ Assigned to me ┐ ┌ In progress ┐ ┌ Waiting on requester ┐ ┌ Resolved, awaiting confirmation ┐
│ 12             │ │ 7           │ │ 4                    │ │ 2                               │
└────────────────┘ └─────────────┘ └──────────────────────┘ └─────────────────────────────────┘
My queue: highest priority first                                              [Open my queue →]
│ Ref              │ Subject                          │ System  │ Priority │ Status      │ Updated │
│ ISP-2026-000123  │ FIIS: cannot upload scene photos │ FIIS    │ ● High   │ In progress │ 2h ago  │
│ …up to 10 rows                                                                              │
```
| Figure | Links to |
|---|---|
| Assigned to me | `/queue` (preset `queue_me`: my open tickets) |
| In progress | `/queue?status=IN_PROGRESS` |
| Waiting on requester | `/queue?status=PENDING_USER_RESPONSE` |
| Resolved, awaiting confirmation | `/queue?status=RESOLVED` |

**Team lead: "My team"** (all the teams the lead leads; a team filter appears if they lead several)
```
┌ Team open ┐ ┌ Unassigned ┐ ┌ Waiting on requester ┐ ┌ Critical and high ┐
│ 37        │ │ 5          │ │ 6                    │ │ 9                 │
└───────────┘ └────────────┘ └──────────────────────┘ └───────────────────┘
Workload by member                                                       [View as table]
  J. Cruz     ████████████▒▒▒░░  14   (stacked bar: critical, high, medium, low)
  M. Santos   ███████▒▒░░        9
  (no one)    ███                5    ← Unassigned
Age of open tickets                                                      [View as table]
  Today ███████ 11 · 1–3 days █████ 9 · 4–7 days ███ 6 · Over 7 days ████ 11
Unassigned team tickets (oldest first, up to 10)                [Open team queue →]
│ ISP-2026-000131 │ Payroll portal login loop │ Payroll │ ○ Not set │ 3d │ [Assign]  ← opens W13 │
```
| Figure | Links to |
|---|---|
| Team open | `/queue?preset=queue_team` |
| Unassigned | `/queue?preset=queue_team&assignee=none` **(new filter)** |
| Waiting on requester | `/queue?preset=queue_team&status=PENDING_USER_RESPONSE` |
| Critical and high | `/queue?preset=queue_team&priority=CRITICAL,HIGH` |
| A member's bar (or one segment) | `/queue?preset=queue_team&assignee=<id>` (`&priority=<p>`) **(new filter)** |
| An age band | `/queue?preset=queue_team&from=…&to=…` (Manila calendar days) |

## W18. Triage and management dashboards, charts and their tables (S02) · approved by PO 2026-12-03 (T133)

**Triage officer: "Triage"**
```
┌ Needs triage ┐ ┌ Oldest waiting ┐ ┌ Received today ┐
│ 4            │ │ 3h 10m         │ │ 41             │
└──────────────┘ └────────────────┘ └────────────────┘
Needs triage (oldest first, up to 10)                               [Open triage queue →]
Today's intake by system                 [View as table]  Today's intake by category  [View as table]
  FIIS     ██████████ 17                                    Access     ███████ 12
  Payroll  ██████ 10                                        Error      ██████ 11
```
| Figure | Links to |
|---|---|
| Needs triage | `/triage` |
| Oldest waiting | `/triage?sort=submittedAt` (the oldest is the first row; a duration, not a count) |
| Received today | `/tickets?from=<today>&to=<today>` |
| A system or category bar | `/tickets?from=<today>&to=<today>&systemId=<id>` (or `categoryId`) |

**Management: "Overview"** (Administrator and Management roles, IA §3.5; System Owners and Auditors get no staff dashboard yet: System Owners get one with Decisions in US11)
```
Period [ This month ▾ ]   Office [ All offices in my scope ▾ ]
┌ Submitted ┐ ┌ Of those, closed ┐ ┌ Still open ┐ ┌ Median first response ┐ ┌ Median resolution ┐
│ 1,284     │ │ 1,190            │ │ 94         │ │ 2h 05m                │ │ 1d 4h             │
└───────────┘ └──────────────────┘ └────────────┘ └───────────────────────┘ └───────────────────┘
Submitted per week (columns, this period)                               [View as table]
Top systems by tickets (bars, top 8)    [View as table]   Top categories (bars, top 8)    [View as table]
```
- Period choices: This month, Last month, This quarter, This year (Manila dates).
- Every figure is about **tickets submitted in the period**, so each one is a list with the same
  `from`/`to`: Submitted → `/tickets?from&to`, closed → `&status=CLOSED`, still open → the open
  statuses, a week column → that week's dates, a bar → `&systemId` or `&categoryId`.
- The medians are durations, not counts. They link to the tickets they are computed from (submitted in
  the period, with a first response or resolution). Tooltip: "Half of the tickets were answered
  faster than this". Working-hours times come with SLA in US9; until then these are elapsed time.

**Charts and "View as table" (all dashboards)**
```
Workload by member                                    [ Chart | Table ]  ← toggle, remembered per chart
│ Member    │ Critical │ High │ Medium │ Low │ Total │
│ J. Cruz   │ 1        │ 4    │ 6      │ 3   │ 14    │   ← every number is a link
```
- Charts use recharts; bars are focusable links with the label "J. Cruz, 14 open tickets, open the
  list". Colours are the priority tokens from the design system, and every chart also shows its numbers.
- Under 600 px wide (390 px phones) the tiles go two per row and charts start as tables.
- States follow W7: loading skeletons per tile, "No tickets" shows 0 (still a link), and one failed
  figure shows "Couldn't load. Retry" without blanking the rest.

**Decisions for the PO (T133)**
1. **SLA figures wait for US9.** "Due today" and "Overdue" (agent) and "At risk" and "Breached" (team
   lead), as drawn in IA §3.2–3.3, need SLA due times, which are not built yet. They are replaced above
   by status-based tiles, and the SLA tiles are added in T155.
2. **Two new list filters** so these figures can link to a matching list: `assignee=none` and
   `assignee=<user id>` (team queue only).
3. **Management figures cover tickets submitted in the period** ("of those, closed"), not "closed in the
   period", so every figure is a list of the same tickets. Throughput by closing date is in the US10
   reports.
4. **Tab order and default** as above, with the tab in the URL so that a dashboard can be bookmarked.
