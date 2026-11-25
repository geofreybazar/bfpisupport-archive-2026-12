# BFP iSUPPORT — Design System

| | |
|---|---|
| **Status** | v1.0, approved by PO 2026-11-25 |
| **Date** | 2026-11-23 |
| **Implements** | Constitution §VI · Spec FR-080 to FR-083 · Analysis §8 (approved direction) |
| **Applies to** | Every screen. Modules MUST NOT define their own colours, type sizes, spacing or component variants |

The tokens below are the single source of truth. In implementation they become CSS custom properties in
the frontend theme file. shadcn/ui components consume them, and no hex values appear in feature code.

---

## 1. Design direction

**Character:** calm, credible, efficient. This is a government work tool for people under time pressure,
so it should be clear before it is attractive.

| Do | Don't |
|---|---|
| Flat surfaces, 1 px borders, generous white space | Gradients, glassmorphism, decorative illustrations |
| One primary action per view, clearly placed | Several competing coloured buttons |
| Text labels with icons | Icon-only controls without an accessible name and tooltip |
| Subtle 150 ms transitions for state changes | Animated entrances, bouncing, parallax |
| Brand red as a thin accent (header rule, logo) | Red as a fill colour for anything that isn't danger |

---

## 2. Colour tokens

Every text and background pairing listed was **measured** against WCAG 2.2 AA on 2026-11-23. The ratio is
shown; text needs 4.5:1 and UI components need 3:1.

### 2.1 Brand
| Token | Hex | Use |
|---|---|---|
| `navy-900` | `#0B1F3A` | Sidebar and top-bar background |
| `navy-800` | `#12294D` | Sidebar hover and active item background |
| `navy-700` | `#1B3A6B` | **Primary**: primary buttons, links, selected states (11.3:1 on white) |
| `navy-600` | `#24508F` | Primary hover; **focus ring** (8.0:1 on white) |
| `navy-200` | `#B8C7E0` | Secondary text on navy-900 (9.7:1) |
| `navy-100` | `#D9E3F2` | Selected row, primary subtle border |
| `navy-50` | `#EEF3FA` | Primary subtle background (navy-700 on it: 10.1:1) |
| `brand-red` | `#B91C1C` | Brand accent only: 3 px rule under the top bar, logo area (6.5:1) |
| `brand-gold` | `#C9A227` | Accent **on navy only** (6.8:1 on navy-900). **Never on white** (2.4:1 fails) |

### 2.2 Neutrals (slate)
| Token | Hex | Use |
|---|---|---|
| `slate-900` | `#0F172A` | Body text, headings (17.9:1) |
| `slate-700` | `#334155` | Strong secondary text; neutral badge text |
| `slate-600` | `#475569` | Secondary text, labels (7.6:1) |
| `slate-500` | `#64748B` | Muted text, placeholder, **form-control borders** (4.8:1 on white; 4.55:1 on slate-50) |
| `slate-300` | `#CBD5E1` | Decorative dividers only, never the sole boundary of a control |
| `slate-200` | `#E2E8F0` | Card and table borders (decorative) |
| `slate-100` | `#F1F5F9` | Neutral badge background, table header |
| `slate-50` | `#F8FAFC` | Page background |
| `white` | `#FFFFFF` | Surface (cards, tables, dialogs) |

> **Rule:** `slate-400` (#94A3B8, 2.56:1) fails the 3:1 contrast required for a control boundary, so it
> is not used for input borders. Inputs use `slate-500`.

### 2.3 Semantic
| Meaning | Text / icon (700) | Background (50) | Border (200) | Ratio |
|---|---|---|---|---|
| Success | `#027A48` | `#ECFDF3` | `#ABEFC6` | 5.1:1 |
| Warning | `#B54708` | `#FFFAEB` | `#FEDF89` | 5.2:1 |
| Danger | `#B42318` | `#FEF3F2` | `#FECDCA` | 6.1:1 |
| Info | `#175CD3` | `#EFF8FF` | `#B2DDFF` | 5.6:1 |
| Internal note | `#93370D` | `#FFFAEB` | `#FEDF89` | 7.2:1 |

Semantic colour is **never the only signal**. Every use pairs it with an icon and/or text (WCAG 1.4.1).

### 2.4 Dark theme
Not in release 1. Tokens are named by role (surface, text-primary, border-subtle…) in implementation, so
a dark theme can be added later by remapping them without touching components.

---

## 3. Typography

**Typeface:** Public Sans (SIL Open Font License; designed for government interfaces), self-hosted, with
weights 400, 500, 600 and 700. Fallback: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`.
**Numbers:** `font-variant-numeric: tabular-nums` in tables, stat cards and reference numbers.
**Monospace** (logs, technical values only): `ui-monospace, "Cascadia Mono", Consolas, monospace`.

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `text-xs` | 12 / 16 | 500 | Badges, table meta, timestamps |
| `text-sm` | 14 / 20 | 400 | **Default UI text**: tables, forms, sidebar |
| `text-base` | 16 / 24 | 400 | Long-form reading: ticket descriptions, messages |
| `text-lg` | 18 / 28 | 600 | Card titles, dialog titles |
| `text-xl` | 20 / 28 | 600 | Section headings |
| `text-2xl` | 24 / 32 | 700 | Page titles |
| `text-3xl` | 30 / 36 | 700 | Stat-card figures |

- Form inputs use 16 px on mobile so iOS doesn't zoom on focus.
- Line length for reading text is at most ~75 characters.
- Text resizes to 200% without loss of content (WCAG 1.4.4).

---

## 4. Spacing, layout, shape, elevation

- **Spacing scale (4 px base):** `1`=4, `2`=8, `3`=12, `4`=16, `5`=20, `6`=24, `8`=32, `10`=40, `12`=48.
  - Component inner padding: 8–16.
  - Gap between cards: 16–24.
  - Page gutters: 16 on mobile, 24 on tablet, 32 on desktop.
- **Breakpoints:** `sm` 640, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1536. Content max width is 1440.
- **Grid:** 12 columns on desktop, 8 on tablet, 4 on mobile.
- **Radius:** `radius-sm` 4 (badges, checkboxes); `radius-md` 6 (inputs, buttons); `radius-lg` 8 (cards,
  dialogs). Pills are fully rounded and used for status badges only.
- **Elevation:** borders first. Shadows are used only where something floats:
  - `shadow-sm` for sticky headers on scroll
  - `shadow-md` for dropdowns and popovers
  - `shadow-lg` for dialogs and drawers
- **Touch targets:** at least 24×24 px (WCAG 2.5.8). Primary mobile controls are at least 44×44 px.
- **Focus:** a 2 px `navy-600` outline with a 2 px offset on every focusable element. It is never
  removed, and it is never hidden by sticky headers (WCAG 2.4.11).

---

## 5. Iconography

**Lucide** icon set (bundled with shadcn/ui), 16 px in dense UI and 20 px in navigation, with 1.75 stroke.
One icon means one thing everywhere:

| Concept | Icon | Concept | Icon |
|---|---|---|---|
| Dashboard | `layout-dashboard` | New ticket | `plus` |
| My tickets | `ticket` | Work queue | `list-checks` |
| Triage | `inbox` | Reports | `bar-chart-3` |
| Administration | `settings` | Audit log | `shield-check` |
| Notifications | `bell` | Attachment | `paperclip` |
| Internal note | `lock` | Public reply | `message-square` |
| Escalate | `arrow-up-circle` | Reassign | `user-round-cog` |
| Help | `circle-help` | Sign out | `log-out` |

Icons beside text are `aria-hidden`. Icon-only buttons have an `aria-label` and a tooltip.

---

## 6. Status and priority (single central mapping, FR-083)

### 6.1 Ticket status
| Status | Badge colours | Icon | Requester-facing wording |
|---|---|---|---|
| Submitted | slate-700 on slate-100 | `inbox` | "Submitted" |
| Assigned | navy-700 on navy-50 | `user-check` | "Assigned to support" |
| In Progress | info-700 on info-50 | `loader-circle` (static) | "Being worked on" |
| Pending User Response | warning-700 on warning-50 | `message-circle-question` | **"Waiting for your reply"** |
| Resolved | success-700 on success-50 | `circle-check` | "Resolved, please confirm" |
| Closed | slate-700 on slate-100 | `lock` | "Closed" |
| Rejected | slate-700 on slate-100, with a dashed border | `circle-x` | "Not accepted", followed by the reason |

Requesters see the plain-language wording, while staff see the short status names. Both come from the
same mapping.

### 6.2 Priority
| Priority | Style | Icon |
|---|---|---|
| Low | slate-600 text, no fill | `chevron-down` |
| Medium | info-700 text, no fill | `equal` |
| High | warning-700 on warning-50 | `chevron-up` |
| Critical | white on danger-700 (6.1:1) | `triangle-alert` |

### 6.3 SLA indicator (P2)
| State | Style |
|---|---|
| On track | slate-600 "Due in 6h" plus `clock` |
| At risk (≥ 75%) | warning style "Due in 45m" plus `clock-alert` |
| Breached | danger style "Overdue 2h" plus `alarm-clock-off` |
| Paused (Pending User Response) | slate-500 "Paused" plus `pause` |

---

## 7. Components

Each component is built once in the shared library (on shadcn/ui primitives) and reused. The component
inventory with props and states is finalised in `/speckit-plan`.

### 7.1 Buttons
| Variant | Use | Style |
|---|---|---|
| Primary | The one main action in a view | navy-700 fill, white text |
| Secondary | Other actions | white, slate-500 border, slate-900 text |
| Ghost | Toolbar or low-emphasis actions | transparent, navy-700 text |
| Danger | Destructive actions (always inside or after a confirm) | danger-700 fill, white text |
| Link | Inline navigation | navy-700, underlined on hover and focus |

- **Sizes:** `sm` 32 px high (tables), `md` 36 px (default), `lg` 44 px (mobile primary, New Ticket).
- **States:** default, hover, focus-visible, active, disabled (50% opacity plus `aria-disabled` and a
  tooltip explaining why), and loading (spinner plus "Saving…", still the same width, double submits
  blocked).

### 7.2 Form controls
- Label above the field, always visible (no placeholder-only labels).
- Required fields are marked "(required)" in text, not only with an asterisk.
- Hint text sits below the label. Errors sit below the field in danger-700 with a `circle-alert` icon,
  linked by `aria-describedby`.
- On submit with errors: an **error summary** box at the top lists each error as a link to its field, and
  focus moves to the summary.
- Validation runs on blur and on submit, never on every keystroke, except for live counters such as
  "180/200 characters".
- Controls:
  - Text input, Textarea (auto-grow)
  - Select, Combobox (searchable, for the system and office lists)
  - Checkbox, Radio group, Switch, Date picker
  - **FileUpload:** drag-and-drop zone plus a "Choose files" button. Each file shows name, size, progress,
    a remove button and its own validation error. Allowed types and limits are stated before upload.

### 7.3 Data table
- Server-side pagination (default 25 rows; options 10/25/50/100), sorting and filtering, with state kept in
  the URL so views can be bookmarked or shared.
- Sticky header, row hover, and the whole row clickable to open the ticket (with a real link inside for
  keyboard and screen-reader users).
- The column set is defined per view. Reference number, subject, status and updated are always present.
- **Below `md`** the table switches to a stacked **card list** with the same data and actions. There is no
  horizontal page scroll.
- Built-in states: loading skeleton rows, empty state, error state with retry, and "no results for these
  filters" with a "Clear filters" action.
- Bulk selection is used only in the triage queue, with a sticky bulk-action bar.

### 7.4 Filter bar and search
- A search box (by reference number, subject or requester) plus up to 4 visible filter dropdowns and a
  "More filters" drawer.
- Active filters appear as removable chips. "Clear all" is available.
- **Saved views** (staff): "My open", "Due today", "Waiting on requester" and others are predefined;
  custom views are P2.

### 7.5 Overlays
- **Dialog:** focused tasks of 1–3 fields, and confirmations. Focus is trapped, Esc closes it, and focus
  returns to the trigger.
- **ConfirmDialog:** the title states the consequence ("Reject this ticket?"), the body says what happens
  and whether it can be undone, and the confirm button carries the verb ("Reject ticket"). The danger
  variant is used for irreversible actions.
- **Drawer/Sheet:** for side tasks that need context kept visible (filters, quick assignment on mobile).
  It slides in from the right on desktop and from the bottom on mobile.

### 7.6 Feedback patterns
| Pattern | When | Behaviour |
|---|---|---|
| Toast | Result of a user action ("Ticket assigned to ICT Systems Team") | Bottom-right, `role="status"`, 5 s, pauses on hover, can include an "Undo" or "View" link |
| Inline alert | Persistent page-level information or warnings (privacy notice, "This ticket is closed") | Static, with semantic style and icon |
| Error summary | Form validation | See §7.2 |
| Banner | System-wide (maintenance, session expiring, offline) | Top of content, can be dismissed unless critical |
| Notification centre | Event notifications | See IA §4 |

### 7.7 Required view states (FR-082)
Every data-driven region implements all four states:

| State | Pattern |
|---|---|
| **Loading** | Skeleton that matches the final layout (no full-page spinners); `aria-busy="true"` |
| **Empty** | Icon, a one-line explanation and the next action. For example: "No tickets yet", then "New ticket" |
| **Error** | What went wrong in plain language, what to do, a "Try again" button, and a reference code for support. Entered data is never lost |
| **Success** | Toast for actions. Confirmation page for ticket submission, showing the reference number with a copy button |

### 7.8 Ticket-specific components
- **TicketHeader:** reference number (copyable), subject, status badge, priority badge, and the primary
  action plus an actions menu.
- **ActivityTimeline:** a chronological list of public replies (white card), internal notes (amber card,
  `lock` icon, the label "Internal: not visible to requester"), system events (a compact grey line, such as
  "Status changed to In Progress by J. Cruz") and attachments. Includes a filter: All, Messages, History.
- **CommentComposer:** a tab-style toggle, **Reply to requester** or **Internal note**. The internal mode
  turns the editor amber and changes the button to "Add internal note", so it is never ambiguous. Supports
  attachments, and keeps an unsent draft.
- **TicketSidePanel:** requester (name, rank, office), affected system, category, priority, team,
  assignee, dates, SLA (P2) and linked tickets. Editable fields are inline selects for authorised roles.
- **StatCard:** label, large tabular figure, optional trend or comparison, and the whole card links to the
  filtered list.

---

## 8. Content and voice

- Plain English, short sentences, active voice. Use "you" for the requester.
- Use BFP terms correctly (NHQ, Regional Office, Fire Station, rank abbreviations).
- Buttons are verbs ("Submit ticket", "Assign", "Mark resolved"), never just "OK" or "Yes".
- Error messages say what happened and how to fix it, without blame and without technical jargon.
- Dates show as "23 Nov 2026, 2:15 PM" for absolute times and "2 hours ago" for relative ones, with the
  exact time on hover or focus. All times are PHT.
- Reference number format: `ISP-2026-000123` (system prefix, year, six-digit Bureau-wide annual
  sequence). It is easy to read aloud over the phone. (PO decision 2026-11-23)

---

## 9. Accessibility checklist (part of every feature's acceptance)

- [ ] All functions work with the keyboard alone; tab order follows the visual order; there are no
      keyboard traps
- [ ] Visible focus on every interactive element, never covered by sticky UI
- [ ] Every control has a visible label or an accessible name; icon buttons have `aria-label`
- [ ] Status, priority, errors and SLA never rely on colour alone
- [ ] Contrast: text 4.5:1, large text and UI components 3:1 (token pairs above are pre-checked)
- [ ] Headings form a logical outline (one `h1` per page); landmarks are present (`header`, `nav`, `main`)
- [ ] A "Skip to main content" link is the first focusable element
- [ ] Dynamic updates (toasts, new messages, async validation) are announced through live regions
- [ ] Usable at 320 px width and 200% zoom with no horizontal page scroll (WCAG 1.4.10)
- [ ] Touch targets are at least 24 px; primary mobile actions at least 44 px
- [ ] Motion respects `prefers-reduced-motion`
- [ ] Session timeout warns at least 2 minutes before expiry and offers to extend; data is kept if the
      session expires (WCAG 2.2.1)
- [ ] Sign-in does not block password managers or paste (WCAG 3.3.8)
