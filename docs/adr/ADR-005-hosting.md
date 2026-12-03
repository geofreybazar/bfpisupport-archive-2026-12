# ADR-005: Hosting

- **Status:** Accepted (PO-3, revised 2026-12-03)
- **Source:** research R-20; NFR-002, NFR-005, NFR-006; T146

## Context

iSUPPORT must be reachable by BFP personnel over the internet, over HTTPS only. Research R-20 assumed
the NHQ data centre. On 2026-12-03 the PO decided to host on a rented VPS first and move later to an
on-premises Windows Server 2019 at NHQ.

## Decision

The same single-host shape on both, so the move changes the host, not the design:

- **One machine** runs everything: a reverse proxy for TLS (Caddy), one Node.js 24 process
  (`backend/dist/main.js`, which also serves the SPA), PostgreSQL 16+, and clamd. Only ports 80 and 443
  are open to the internet. PostgreSQL and clamd listen on localhost only.
- **The app trusts only a local proxy** (`trust proxy` is `loopback`), so the proxy must stay on the
  same machine.
- **VPS phase:** Ubuntu Server 24.04 LTS (assumed until the provider is chosen), with systemd services
  and daily backups copied off the VPS.
- **On-premises phase:** Windows Server 2019 with the Windows builds of PostgreSQL, ClamAV and Caddy,
  and the app run as a Windows service by WinSW. Node 24 supports Windows Server 2016 and later
  (Tier 1). Backups run as scheduled tasks.
- **Email** goes through an SMTP relay chosen with BFP ICT (to be confirmed); emails carry no ticket
  content.
- **Move:** restore the latest backup on the new server, copy `UPLOAD_DIR`, keep the same secrets
  (above all `MFA_ENCRYPTION_KEY`), switch DNS, then wipe the VPS and its backups.

## Consequences

- One app process is enough for NFR-003 on the development machine (`perf/README.md`). Running
  more needs a shared rate-limit store (security checklist O-8), so it is not planned.
- The VPS provider has physical access to the data during the first phase: a question for the DPO
  (PIA inputs §7).
- Windows Server 2019 is in Microsoft extended support until 9 January 2029. Plan the next OS
  before then.
- The runbook covers both platforms: [docs/ops/runbook.md](../ops/runbook.md).
