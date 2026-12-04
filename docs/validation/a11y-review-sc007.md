# In-house accessibility review (SC-007, T175)

|               |                                                                                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Criterion** | SC-007: an in-house review of sign-in, new ticket, ticket detail and work queue, with manual keyboard and screen-reader checks, finds no WCAG 2.2 AA blocking issues |
| **Standard**  | WCAG 2.2 Level AA (FR-080), mobile use (FR-081)                                                                                                                      |
| **Decision**  | PO 2026-12-03: done in-house by BFP, no outside team                                                                                                                 |
| **Status**    | Protocol ready. **Review not yet run.** §5 and §6 are empty until it is                                                                                              |
| **Updated**   | 2026-12-04                                                                                                                                                           |

Automated checks already run on every build (T139, `e2e/tests/a11y.spec.ts`): an axe scan of every P1
page per role at desktop and 390 px, and a keyboard-only walk of the four flows that checks focus is
visible. Automated tools find roughly a third of WCAG failures. This review covers the rest by hand.

## 1. Pass criteria

SC-007 passes when, for all four flows in §4, on every setup in §3:

1. No **Blocker** is open (§6 severities).
2. Every **Serious** finding is fixed, or the PO has accepted it in writing with a fix date.
3. The T139 suite is green on the build that was reviewed (`cd e2e && npx playwright test a11y.spec.ts`).

## 2. Reviewers

- Two BFP staff, ideally one from ICT and one who is not a developer of iSUPPORT. Before starting, each
  spends 30 minutes with the screen reader on a familiar site to learn its basic keys.
- If a BFP staff member who uses a screen reader daily is willing, a 30-minute session with them on the
  new ticket flow is worth more than any other check here. Record it as its own setup in §5.

## 3. Setups

Run every flow on each setup. Use the staging build (production configuration, clamd on).

| ID  | Device         | Browser           | Assistive technology                                                            |
| --- | -------------- | ----------------- | ------------------------------------------------------------------------------- |
| D1  | Windows laptop | Chrome or Edge    | Keyboard only (no mouse)                                                        |
| D2  | Windows laptop | Firefox or Chrome | **NVDA** (free) with speech, browse and focus modes                             |
| D3  | Windows laptop | Chrome or Edge    | Browser zoom **200%**, then a 1280 px window at **400%** (reflow to 320 CSS px) |
| D4  | Android phone  | Chrome            | **TalkBack**, swipe navigation                                                  |
| D5  | Any            | Chrome or Edge    | Windows **Contrast themes** (forced colours) on                                 |

## 4. Flows and checks

Accounts: the seed accounts in staging (`requester`, `agent`, `admin` with two-step verification).
Tick each box per setup in §5. The WCAG criterion is in brackets.

### 4.1 Common to every page

- [ ] Page title names the page and the app (2.4.2). On navigation, focus moves to the main `h1` and the
      screen reader reads it (FR-080).
- [ ] **Skip link** is the first Tab stop and moves to the main content (2.4.1).
- [ ] Headings and landmarks (banner, navigation, main) are in a sensible order; NVDA's elements list
      (Insert+F7) shows them (1.3.1, 2.4.6).
- [ ] Tab order follows the visual order; nothing is reachable that is hidden; nothing traps focus except
      an open dialog, which returns focus to its trigger when closed (2.4.3, 2.1.2).
- [ ] Focus is always visible and **never hidden** behind the sticky header, the mobile tab bar or a
      toast (2.4.7, 2.4.11).
- [ ] Every control's spoken name contains its visible label (2.5.3). Icon-only buttons have a name.
- [ ] Targets are at least 24×24 px or well spaced, especially on the phone (2.5.8).
- [ ] Status and priority are never shown by colour alone (1.4.1). Text contrast ≥ 4.5:1, icons and
      borders of controls ≥ 3:1 (1.4.3, 1.4.11). Spot-check with the browser's contrast picker.
- [ ] At 200% and at 320 px reflow nothing is cut off and nothing needs sideways scrolling, except
      data tables (1.4.4, 1.4.10). With 1.5× line height and 2× letter spacing (a text-spacing
      bookmarklet) no text overlaps (1.4.12).
- [ ] Toasts and "Saved" messages are read without moving focus (4.1.3).
- [ ] Help (3.2.6): no help link is in the shell in P1. When US13 adds one, it must sit in the same
      place on every page; until then mark this N/A.

### 4.2 Sign-in (S01, including forgot password and two-step verification)

- [ ] Email and password have labels, and the browser and password managers can **fill and paste**
      them; the one-time code field accepts paste (3.3.8 Accessible Authentication).
- [ ] A wrong password: the error is read out, is linked to the form, and focus goes to it (3.3.1,
      3.3.3).
- [ ] The lockout message (after 5 failures) is read and says when to try again.
- [ ] Forgot password: the "check your email" confirmation is read.

### 4.3 New ticket (S03 and the confirmation page)

- [ ] Category radio cards: one Tab stop, arrow keys move between them, and each one's name and
      description are read (4.1.2, 1.3.1).
- [ ] System combobox: typing filters, the number of results is announced, arrows choose, Enter
      selects, Escape closes; "I'm not sure which system" is reachable and read (4.1.2).
- [ ] Subject and description: labels, the character count is announced politely (not on every key),
      the bug prompt template is read.
- [ ] Attachments: the file picker opens with Enter or Space; the **privacy notice** above it is read
      before the picker; upload progress, a scan result and a type or size error are each announced;
      each file's remove button names the file.
- [ ] Submit with fields missing: an error summary is read and each error is next to its field and
      linked to it (3.3.1, 3.3.3). Already-entered data is kept (3.3.7).
- [ ] Confirmation: the reference number is read and can be copied by keyboard; "Copied" is announced.

### 4.4 Ticket detail (S05 requester, S06 staff)

- [ ] The status, priority and SLA read as text, not just colour or an icon.
- [ ] The history/conversation is a list in time order; each entry's author, time and type (reply,
      internal note, status change) are read. Internal notes are clearly identified to staff.
- [ ] Reply box: labelled; for staff, "internal note" vs "reply to requester" is announced before
      sending; a sent message is announced.
- [ ] Attachments download by keyboard and their names, sizes and types are read.
- [ ] Staff actions (assign, change status, priority): every one can be done by keyboard and screen
      reader, dialogs are labelled, and a version conflict ("someone else changed this") is read.

### 4.5 Work queue (S07)

- [ ] The ticket table has a caption or label, column headers are read with each cell (1.3.1). The
      sort order, chosen in the filters, is announced with the results.
- [ ] Tabs (Mine / My team) work with arrow keys and announce the selected tab.
- [ ] Filters: labelled; applying one announces the new result count.
- [ ] Pagination is reachable and the current page is announced.
- [ ] Triage bulk actions: row checkboxes are named by the ticket reference; the number selected is
      announced; the bulk dialog is labelled and reports its result.
- [ ] On the phone, the card layout keeps reference, subject, status and SLA in that order, and every
      action available on desktop is reachable (FR-081).

## 5. Results

One row per flow per setup. Result: **Pass**, or the finding IDs from §6.

| Flow          | D1 keyboard | D2 NVDA | D3 zoom/reflow | D4 TalkBack | D5 contrast | Reviewer | Date |
| ------------- | ----------- | ------- | -------------- | ----------- | ----------- | -------- | ---- |
| Common (4.1)  |             |         |                |             |             |          |      |
| Sign-in       |             |         |                |             |             |          |      |
| New ticket    |             |         |                |             |             |          |      |
| Ticket detail |             |         |                |             |             |          |      |
| Work queue    |             |         |                |             |             |          |      |

Build reviewed (commit): ______ · T139 suite green on it: ☐

**SC-007 verdict:** ☐ Pass ☐ Fail. Signed by the reviewers ______ and the PO ______, on ______.

## 6. Findings

Severity:

- **Blocker:** a user of that setup cannot complete the flow, or loses data (e.g. a keyboard trap, an
  unlabelled required field, a submit error that is not announced).
- **Serious:** the flow can be completed only with difficulty or guesswork, or a WCAG AA criterion
  fails on a key control.
- **Minor:** an AA criterion is technically met but the experience is poor, or a non-key failure.

| ID  | Flow / setup | WCAG | Severity | Finding (steps to reproduce) | Fix (commit / task) | Retested | Status |
| --- | ------------ | ---- | -------- | ---------------------------- | ------------------- | -------- | ------ |
|     |              |      |          |                              |                     |          |        |

Every fix gets a regression check in `e2e/tests/a11y.spec.ts` where one can be automated.
