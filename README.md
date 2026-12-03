# BFP iSUPPORT

The Bureau of Fire Protection's Integrated Support and Problem Resolution System: personnel report
problems with BFP information systems and ask for help, and support teams triage, work and resolve
those tickets.

**Status:** P1 (submit and track, triage, work, confirm and auto-close, notifications, administration,
audit, dashboards) is built and tested. P2/P3 (SLA, reports, decisions, ratings, knowledge base) are
planned. See [specs/001-isupport-core/tasks.md](specs/001-isupport-core/tasks.md).

## Quickstart

Needs Node.js 24 with npm 11, and either Docker or a local PostgreSQL 16+.

```bash
cp .env.example .env                               # fill in local values; never commit secrets
docker compose -f docker/compose.dev.yml up -d     # PostgreSQL, ClamAV and Mailpit (dev only)
npm install
npm run db:migrate                                 # creates the schema in isupport_dev
npm run db:seed                                    # offices, catalogue, one account per role
npm run dev                                        # API on :3000, app on http://localhost:5173
```

Sign in as `requester.test@isupport.local`, `agent.test@…`, `lead.test@…`, `triage.test@…`,
`owner.test@…`, `admin.test@…`, `management.test@…` or `auditor.test@…` with the development password
`isupport dev password` (the admin is asked to set up MFA first). Mail lands in Mailpit at http://localhost:8025.

Without Docker, the local-database and Mailpit setup is in
[quickstart.md §2](specs/001-isupport-core/quickstart.md#2-setup-local).

## Checks

```bash
npm run lint && npm run typecheck && npm test && npm run test:api && npm run test:e2e && npm run build
```

`test:api` uses only the `isupport_test` database. `test:e2e` needs `npx playwright install chromium`
once. The load test is separate: [perf/README.md](perf/README.md).

## Where to read next

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): what runs, where the code is, the security rules
- [docs/DATA_MODEL.md](docs/DATA_MODEL.md): the tables
- [docs/ops/runbook.md](docs/ops/runbook.md): installing, backing up and upgrading a server
- [docs/adr/](docs/adr/): decisions; [docs/ux/](docs/ux/README.md): the approved designs
- [specs/001-isupport-core/](specs/001-isupport-core/spec.md): requirements, plan, API contracts
- [CONTRIBUTING.md](CONTRIBUTING.md): how changes are made
