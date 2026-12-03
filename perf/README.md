# Load tests (T142, NFR-003, NFR-004, quickstart V16)

NFR-003: at 500 concurrent users, ticket lists and detail pages appear in under 2 s for 95% of
requests, and 12-month reports finish in under 10 s. NFR-004: that still holds with 5 years of tickets
(about 300,000).

## Run

```bash
# 1. A separate database, then 300k tickets, 3M events and 600k messages (about 3 minutes).
createdb isupport_perf
DATABASE_URL='postgresql://…/isupport_perf?…' npm run perf:seed -w backend

# 2. The built app against it. NODE_ENV=test only switches off per-IP throttling (all k6 users share
#    one IP; production users do not) and keeps account mail in memory.
npm run build
cd backend && DATABASE_URL='postgresql://…/isupport_perf?…' NODE_ENV=test JOBS_DISABLED=1 \
  APP_ORIGIN=http://localhost:3000 node dist/main.js

# 3. Each script ramps to 500 virtual users for 1 min, holds 3 min, and ramps down.
k6 run perf/lists.js    # lists, search and dashboards, per role
k6 run perf/detail.js   # ticket detail and timeline
```

`perf:seed` refuses any database whose name does not end in `_perf`. The scripts sign in the
development seed accounts once and share their sessions. `-e STAGES_SCALE=0.1` gives a short smoke run.

**Load model.** Each virtual user is one person and waits 5–15 s between page views, so 500 users
make about 50 page views a second (about 80 API requests). `-e THINK_MIN=1 -e THINK_MAX=3` is a
stress run at 3× that rate. In `lists.js`, half the users are requesters, a quarter agents, and the
rest team leads, triage officers and management. Management users load the year-to-date dashboard
(`this_year`), which stands in for the 12-month report.

**Data.** There are 300k tickets, spread evenly over 5 years (about 60k a year, 5,000 a month).
They belong to 30k requesters in 847 offices and are worked by 41 teams. 10% are "not sure" tickets
that go to triage. Each ticket has 10 events and 2 messages.

## Results on the development machine, 2026-12-03

These numbers hold only for the machine they were measured on: one 12-core, 11 GB WSL2 machine
running Postgres, the app and k6 together, with one Node process. They show the code is fast enough;
they do not show the production server is. NFR-003 is accepted by the rerun on the deployment
server (below).

| Run (500 virtual users)                    | p95                           | Target   | Errors      |
| ------------------------------------------ | ----------------------------- | -------- | ----------- |
| `lists.js`: lists, search, dashboards      | 0.31 s                        | < 2 s    | 0 of 22,606 |
| `lists.js`: year-to-date management report | 0.85 s                        | < 10 s   | (same run)  |
| `detail.js`: ticket detail and timeline    | 0.05 s                        | < 2 s    | 0 of 23,050 |
| Stress, `lists.js` at 1–3 s think time     | 4.4 s (lists), 4.8 s (report) | none set | 0 of 31,696 |

The slowest endpoints in the passing run were the year-to-date management report (p95 0.85 s), the
Bureau-wide all-tickets list (0.75 s) and word search (0.65 s). Each one scans the whole visible scope.

The stress run saturates at about 115 requests a second. Both Postgres CPU and the one Node process
are the limit there.

## Rerun on the deployment server

Before go-live, repeat the three steps on the production server (or an identical one), against a
`*_perf` database there, never the live one. Run k6 from a second machine on the same network, so
k6 does not compete with the app for CPU: `k6 run -e BASE_URL=https://<server> perf/lists.js`.
Record the p95 figures in the release checklist (T147). If they miss the targets, tune Postgres
memory first (`shared_buffers` about a quarter of RAM), then the pool size and the number of Node
processes. Each process opens up to 30 connections, so processes × 30 must stay under Postgres's
`max_connections`.

## What tuning changed

The first run at 500 users failed: 77% of requests errored and p95 was 19.6 s. These changes fixed it:

1. **Connection pool raised from 10 to 30.** The default pool was exhausted, so requests timed out
   waiting for a connection (`backend/src/prisma/prisma.service.ts`).
2. **Lists run the page and the total in parallel.** Before, they ran as one transaction that held
   a single connection for both queries. This applies to staff lists, My tickets and notifications.
3. **The management report counts and computes medians in SQL.** Before, it loaded every ticket in
   the period into Node (about 55k rows a year). The SQL scope mirrors the visibility rule
   (`ticketVisibilitySql`), and the API test checks every weekly figure against its list.
4. **New index on `Ticket.updatedAt DESC`.** It serves the default list sort.
5. **No parallel query on the app's connections** (`max_parallel_workers_per_gather=0`). With many
   concurrent users, parallel workers cost more than they saved. This one change took the list p95
   from 7.4 s to 0.86 s.

## Not covered here, and risks

- **Hosting:** production Postgres settings (`shared_buffers`, `work_mem`) and running more than one
  Node process are part of the hosting runbook (T146). These runs used Postgres's defaults, including
  128 MB of shared buffers for a 1 GB database.
- **Bureau-wide scope:** a list total or report over that scope still scans every visible ticket.
  It is fine at 5 years of data. If volumes grow well past NFR-004, keep counts per day, or estimate
  totals for Bureau-wide scope.
- **Not load-tested:** ticket submission, uploads and the background jobs. The NFR-003 timing
  targets are about reads.
