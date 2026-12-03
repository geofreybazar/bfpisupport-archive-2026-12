# Quickstart & Validation Guide: BFP iSUPPORT Core Platform

| | |
|---|---|
| **Status** | P1 **implemented**: §2–§4 are valid now (V16 needs k6, see `perf/README.md`). §5 is the hosting-neutral shape; the runbook is T146 |
| **Related** | [plan.md](plan.md) · [contracts/](contracts/) · [data-model.md](data-model.md) |

## 1. Prerequisites
- Node.js 24 LTS and npm 11, which comes with Node 24.
- Docker, for the local PostgreSQL 16, ClamAV (clamd) and Mailpit (a local SMTP sink with a web UI).
- Browsers for Playwright: `npx playwright install chromium`.

## 2. Setup (local)

```bash
cp .env.example .env                 # placeholders only; fill in local values
docker compose -f docker/compose.dev.yml up -d     # postgres:16, clamav, mailpit
npm install                          # installs all workspaces (backend, frontend, shared, e2e)
npm run db:migrate                   # prisma migrate dev (isupport_dev)
npm run db:seed                      # offices (NHQ + 1 region tree), 8 categories, sample systems/teams, one user per role
npm run dev                          # API on :3000, Vite on :5173 (proxies /api)
```

**Without Docker:** a local PostgreSQL 16+ works too. Create `isupport_dev` and `isupport_test`, and
point the URLs at the socket, e.g. `postgresql://<you>@localhost/isupport_dev?host=/var/run/postgresql`.
Leave `CLAMD_HOST` empty in development to use the no-op scanner (it still rejects the EICAR test file).
For email, install the Mailpit release binary (Linux amd64, from github.com/axllent/mailpit releases;
check its SHA-256 against the digest GitHub lists for the asset) into `~/.local/bin`, run `mailpit`, and
set `SMTP_HOST=localhost`, `SMTP_PORT=1025`. The E2E suite starts and stops its own Mailpit, so stop
yours before running it. Seeded users share the password `isupport dev password` (development only).

The required environment variables (validated by Zod at boot, which fails fast) are:
- `DATABASE_URL`, `DATABASE_URL_TEST`
- `JWT_SECRET`, `REFRESH_SECRET`, `MFA_ENCRYPTION_KEY`
- `APP_ORIGIN`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`
- `UPLOAD_DIR`
- `CLAMD_HOST`, `CLAMD_PORT`

In production the app **refuses to start** without a malware scanner configured, with `Secure` cookies
off, or with a test database URL.

## 3. Quality gate (constitution, Development Workflow §2)

```bash
npm run lint && npm run typecheck && npm test && npm run test:api && npm run test:e2e && npm run build
```

| Command | Proves |
|---|---|
| `npm test` | Unit tests: transitions matrix, visibility predicate, recipients, reference numbers, TOTP vectors, file sniffing, permission map, and the route-auth coverage check |
| `npm run test:api` | API tests against `isupport_test` only (the guard refuses any other database name): allowed / denied / out-of-scope (404) for every route |
| `npm run test:e2e` | The Playwright critical flows below, plus axe scans |

## 4. Validation scenarios (map to the spec's independent tests)

Seeded accounts use `*.test@isupport.local`. Mail is visible at `http://localhost:8025` (Mailpit).

| # | Scenario | Steps | Expected |
|---|---|---|---|
| V1 | Submit and track (US-1) | As `requester`: New ticket → System Bug, FIIS, subject and description, attach a PNG → Submit | Confirmation shows `ISP-<year>-000001`. The ticket appears in My tickets. A "received" mail arrives in Mailpit |
| V2 | Validation (US-1 scenario 2) | Submit empty; attach a renamed `.exe` as `.png`; attach an 11 MB file | An error summary and per-field errors. The fake PNG gets `ATTACHMENT_TYPE_NOT_ALLOWED`, the large file `ATTACHMENT_TOO_LARGE`. Typed text is kept |
| V3 | Malware | Attach the EICAR test file | 422 `ATTACHMENT_REJECTED`; the file is not stored |
| V4 | Triage (US-2) | As `triage`: open Triage, assign one ticket with priority High, reject another as a duplicate of V1 | The statuses change and the history shows both. The requester sees the duplicate reason and the link |
| V5 | Scope 404 (US-2 scenario 4, SC-006) | As `triage.region2` (another region): `GET /api/v1/tickets/ISP-…-000001` | **404**, never 403 |
| V6 | Work loop (US-3) | As `agent`: Start → internal note → "Wait for the requester's reply" → as requester, reply → as agent, Resolve with no summary, then with a summary | Pending → In Progress happens automatically on the reply. Resolving with no summary is blocked. The requester never sees the note in the UI, the API or Mailpit |
| V7 | Confirm, reopen, auto-close (US-4) | Confirm ticket A. Reopen ticket B with a reason. For ticket C: `npm run jobs:run -- auto-close --now=+8d` | A is Closed and read-only. B is back In Progress with reopen count 1. C is Closed with an `AUTO_CLOSED` event |
| V8 | Concurrency (edge case) | Two browser sessions as `lead` and `triage` both assign the same ticket | The second gets "This ticket changed" with the current state; nothing is overwritten |
| V9 | Notifications outage (US-5 scenario 2) | Stop Mailpit (`docker compose stop mailpit`, or end the `mailpit` process), then reply on a ticket, then start Mailpit again and run `npm run jobs:run -- email-outbox` (or wait up to 30 s) | The action succeeds and the in-app bell updates. The email arrives after the restart, exactly once |
| V10 | Admin (US-6) | As `admin`: create an office under the region, a user with Support Agent, add them to a team, add a system with that team as default; then deactivate the user | The deactivated user cannot sign in, their history is kept, and their open tickets are flagged to the lead |
| V11 | Bulk import (FR-064) | Upload `e2e/fixtures/personnel-import.csv` (10 rows, 2 invalid) | The preview shows 8 valid and 2 invalid with reasons. Committing creates 8 users and sends 8 password-set emails |
| V12 | Auth hardening (FR-065, 065a, 065b) | 5 wrong passwords; forgot-password for an unknown email; admin sign-in without MFA | Locked for 15 minutes. The response is identical to the one for a known email. Admin sign-in is forced into MFA enrolment |
| V13 | Audit (US-7) | As `auditor`: filter the audit log for the V12 failures, a role change from V10, a reassignment and an attachment download | All are present with actor, time, target and before/after values. No edit or delete exists in the UI or the API, and a direct SQL `UPDATE` fails (trigger) |
| V14 | Dashboards (US-8) | Sign in as each role | Every count equals the row total of the list it links to |
| V15 | Accessibility and responsive (FR-080/081) | `npm run test:e2e -- --grep @a11y`; open requester pages at 390 px | No axe violations at levels serious or critical, and no horizontal overflow |
| V16 | Performance (NFR-003) | `npm run perf:seed` (300k tickets), then `k6 run perf/lists.js` | p95 under 2 s for lists and detail pages at 500 virtual users |

## 5. Deployment shape (hosting-neutral, R-20)

A TLS reverse proxy (nginx or Caddy) sits in front of `node backend/dist/main.js`, which serves the API
and `frontend/dist`. Alongside it run PostgreSQL 16+, clamd, the SMTP relay and `UPLOAD_DIR` on
persistent, backed-up storage (NFR-006). PO-3 is decided (a VPS first, then Windows Server 2019 on-premises); the runbook for both is T146.
