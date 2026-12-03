# iSUPPORT operations runbook (T146)

|                |                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Applies to** | The VPS (phase 1, Ubuntu 24.04 assumed) and the NHQ Windows Server 2019 (phase 2). [ADR-005](../adr/ADR-005-hosting.md) |
| **Status**     | Written, **not yet run on a real server**. Values in `<angle brackets>` are still to be decided                         |
| **Updated**    | 2026-12-03                                                                                                              |

Still to be decided: `<domain>` (for example `isupport.bfp.gov.ph`), the VPS provider, the SMTP relay
(`<smtp-host>`, `<smtp-port>`, `<from-address>`), the off-server backup location `<backup-target>`, and
backup retention (DPO, PIA inputs §5).

## 1. What runs

| Part                | Listens on       | Linux (VPS)                          | Windows Server 2019                                     |
| ------------------- | ---------------- | ------------------------------------ | ------------------------------------------------------- |
| Caddy (TLS)         | 80, 443 (public) | `caddy` package, systemd             | `caddy.exe` as a service (WinSW)                        |
| iSUPPORT            | 127.0.0.1:3000   | systemd unit `isupport`              | `isupport` service (WinSW)                              |
| PostgreSQL 16 or 17 | 127.0.0.1:5432   | `postgresql` package                 | EDB installer (check its platform list for Server 2019) |
| clamd               | 127.0.0.1:3310   | `clamav-daemon` + `clamav-freshclam` | ClamAV for Windows, `clamd` and `freshclam` as services |

The firewall allows only 80 and 443 in, plus SSH or RDP from BFP admin addresses only.

## 2. First install

### 2.1 Prepare the machine

**Linux:**

```bash
sudo apt update && sudo apt install -y postgresql clamav-daemon clamav-freshclam caddy git
# Node 24 from nodejs.org (or NodeSource); check: node -v  → v24.x
sudo useradd --system --create-home --home-dir /opt/isupport isupport
sudo mkdir -p /var/lib/isupport/uploads && sudo chown isupport: /var/lib/isupport/uploads
sudo mkdir -p /var/backups/isupport && sudo chown postgres: /var/backups/isupport
```

**Windows:** install Node 24 LTS (x64 MSI), PostgreSQL (EDB installer, service account default),
ClamAV for Windows, Caddy (`caddy.exe`) and Git. Create `D:\isupport\app`, `D:\isupport\uploads` and
`D:\isupport\backups` on a data disk that is backed up.

On both: in `clamd.conf` set `TCPSocket 3310` and `TCPAddr 127.0.0.1`; let freshclam update daily.

### 2.2 Database

```sql
-- as the postgres superuser
CREATE ROLE isupport LOGIN PASSWORD '<strong password>';
CREATE DATABASE isupport OWNER isupport;
```

The first migration creates the `citext` extension itself.

Memory settings in `postgresql.conf` (restart after). For a machine with `R` GB of RAM:

| Setting                | Value                            |
| ---------------------- | -------------------------------- |
| `shared_buffers`       | R / 4 (for example 4GB on 16 GB) |
| `effective_cache_size` | R × 3 / 4                        |
| `work_mem`             | 16MB                             |
| `maintenance_work_mem` | 512MB                            |
| `max_connections`      | 100 (the app uses at most 30)    |
| `listen_addresses`     | `localhost`                      |

### 2.3 The app

```bash
git clone <repo-url> /opt/isupport/app     # Windows: D:\isupport\app
cd /opt/isupport/app && git checkout <release-tag>
npm ci && npm run build
```

Create `backend/.env` (readable only by the service account). Generate each secret separately
(`openssl rand -base64 48`, and `openssl rand -base64 32` for the MFA key; on Windows use Git Bash's
`openssl`). Keep a copy of the secrets in BFP's password vault: **losing `MFA_ENCRYPTION_KEY` locks every
administrator out of MFA.**

```dotenv
NODE_ENV=production
PORT=3000
APP_ORIGIN=https://<domain>
DATABASE_URL=postgresql://isupport:<password>@localhost:5432/isupport
JWT_SECRET=<random>
REFRESH_SECRET=<another random>
MFA_ENCRYPTION_KEY=<32 bytes, base64>
COOKIE_SECURE=true
SMTP_HOST=<smtp-host>
SMTP_PORT=<smtp-port>
SMTP_FROM="iSUPPORT <from-address>"
UPLOAD_DIR=/var/lib/isupport/uploads        # Windows: D:\isupport\uploads
CLAMD_HOST=127.0.0.1
CLAMD_PORT=3310
```

Then create the schema and the first administrator (this runs once; the seed script refuses to run
in production):

```bash
npm run db:deploy -w backend
npm run setup -w backend -- --email <admin email> --first <first name> --last <last name> --rank "<rank, position>"
```

`setup` creates the NHQ office, the 8 ticket categories and the administrator, then queues a
password-set email. It also prints the link (valid 72 hours, single use) in case email is not working
yet. Hand it over in person. The administrator sets up MFA at first sign-in, then adds offices,
teams, systems and personnel in the app.

### 2.4 Services

**Linux:** `/etc/systemd/system/isupport.service`

```ini
[Unit]
Description=iSUPPORT
After=network.target postgresql.service clamav-daemon.service

[Service]
User=isupport
WorkingDirectory=/opt/isupport/app/backend
ExecStart=/usr/bin/node dist/main.js
Restart=always
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

`sudo systemctl enable --now isupport`. Logs: `journalctl -u isupport`.

**Windows:** download WinSW (x64) as `D:\isupport\isupport-service.exe` with this
`isupport-service.xml` next to it, then run `isupport-service.exe install` and `start`:

```xml
<service>
  <id>isupport</id>
  <name>iSUPPORT</name>
  <executable>C:\Program Files\nodejs\node.exe</executable>
  <arguments>dist\main.js</arguments>
  <workingdirectory>D:\isupport\app\backend</workingdirectory>
  <onfailure action="restart" delay="10 sec"/>
  <log mode="roll-by-size"><sizeThreshold>10240</sizeThreshold><keepFiles>14</keepFiles></log>
  <depend>postgresql-x64-17</depend>
</service>
```

Run the service as a dedicated low-privilege account that can read `D:\isupport\app` and write
`D:\isupport\uploads`. Set `<depend>` to the actual PostgreSQL service name. Caddy gets the same
treatment with its own XML (`caddy.exe run --config D:\isupport\Caddyfile`).

### 2.5 TLS (Caddy)

`Caddyfile` (`/etc/caddy/Caddyfile` on Linux):

```text
<domain> {
    reverse_proxy 127.0.0.1:3000
    request_body {
        max_size 12MB
    }
}
```

On the VPS, Caddy gets and renews a Let's Encrypt certificate by itself once DNS points at the server
and port 80 is open. It uses TLS 1.2 and 1.3 only and redirects HTTP to HTTPS. On-premises, if
the server is not reachable from the internet for certificate checks, use a certificate from BFP or a
commercial CA: `tls <cert.pem> <key.pem>` inside the block, and diarise its renewal.

### 2.6 Check

- `https://<domain>/api/v1/health` returns `{"status":"ok"}`.
- An SSL Labs test (or `testssl.sh`) of `<domain>` grades A or better.
- Upload the EICAR test file on a new ticket: it is refused (scanner works).
- Trigger a forgot-password email to yourself: it arrives (relay works).
- Fill in the pre-release review in [docs/security/checklist.md](../security/checklist.md) §3.

## 3. Backups and restore (NFR-006)

Daily at 01:00: a database dump plus a copy of `UPLOAD_DIR`, kept `<N>` days (DPO to decide; 30
assumed), and copied to `<backup-target>` off the server. A backup on the same disk is not a backup.

**Linux:** `/etc/cron.d/isupport-backup`

```bash
0 1 * * * postgres pg_dump -Fc isupport > /var/backups/isupport/db-$(date +\%F).dump && find /var/backups/isupport -name 'db-*.dump' -mtime +30 -delete
30 1 * * * root rsync -a --delete /var/lib/isupport/uploads/ <backup-target>/uploads/ && rsync -a /var/backups/isupport/ <backup-target>/db/
```

**Windows:** a scheduled task (daily, 01:00, as an account with access to both folders) running
`D:\isupport\backup.ps1`:

```powershell
$day = Get-Date -Format yyyy-MM-dd
& "C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" -Fc -U isupport -f "D:\isupport\backups\db-$day.dump" isupport
Get-ChildItem D:\isupport\backups\db-*.dump | Where-Object LastWriteTime -lt (Get-Date).AddDays(-30) | Remove-Item
robocopy D:\isupport\uploads <backup-target>\uploads /MIR /R:2 /W:5
robocopy D:\isupport\backups <backup-target>\db /E /R:2 /W:5
```

Store the database password for the task in `%APPDATA%\postgresql\pgpass.conf` of that account.

**Restore test, every quarter and before go-live,** on a spare machine or VM:

1. Install as in §2.1–2.3, but skip `db:deploy` and `setup`.
2. `createdb -O isupport isupport` then `pg_restore -d isupport --no-owner --role=isupport db-<date>.dump`.
3. Copy the uploads folder into `UPLOAD_DIR`.
4. Start the app; sign in; open a ticket with an attachment and download it.
5. Write the date, the backup used and the result in the release checklist.

## 4. Upgrades

1. Read the release notes for new environment variables or manual steps.
2. Take a backup now (§3 commands by hand).
3. `git fetch && git checkout <new-tag> && npm ci && npm run build`
4. `npm run db:deploy -w backend` (migrations follow expand → migrate → contract, so the previous release still runs on the new schema).
5. Restart the service and check `/api/v1/health`.
6. Roll back: check out the previous tag, rebuild, restart. If the migration must be undone, restore
   the backup from step 2.

## 5. Monitoring (security checklist O-4)

The minimum until BFP has a monitoring tool:

- An external uptime check on `https://<domain>/api/v1/health` every 5 minutes, alerting ICT by email
  or SMS.
- Each morning, an ICT staff member runs these checks (or a scheduled script mails them):

```sql
SELECT count(*) FROM "EmailOutbox" WHERE status = 'FAILED' AND "createdAt" > now() - interval '1 day';
SELECT count(*) FROM "AuditEntry" WHERE action = 'AUTH_LOCKED' AND "occurredAt" > now() - interval '1 day';
SELECT count(*) FROM "Attachment" WHERE "scanStatus" = 'PENDING_SCAN';
```

Failed emails mean the relay is down; a jump in lockouts can mean password guessing; files waiting for
a scan mean clamd is down.

- Disk space on the database and uploads disks below 80%.
- The certificate expiry date, if it is not renewed automatically.

## 6. Moving from the VPS to Windows Server 2019

1. Set up the Windows server as in §2, with the **same** `.env` secrets (new `DATABASE_URL`, paths and
   possibly `APP_ORIGIN`). Do not run `db:deploy` or `setup`.
2. Announce a maintenance window. Stop the app on the VPS.
3. Take a final dump and copy it and the uploads folder to the new server; restore as in §3.
4. Start the app on Windows and run the §2.6 checks against a hosts-file entry.
5. Point DNS at the new server; once it resolves, check again from outside.
6. After a week without problems, wipe the VPS disks and its backups, and record that in writing
   for the DPO.

## 7. Before go-live: load test on the real server

Rerun the k6 test against this server, as described in [perf/README.md](../../perf/README.md)
("Rerun on the deployment server"), using a `*_perf` database here, never the live one. Record the
p95 figures in the release checklist (T147).
