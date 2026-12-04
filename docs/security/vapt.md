# Pre-release vulnerability assessment and penetration test (T176)

|              |                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------- |
| **Requires** | NFR-002, constitution Quality Gates; closes security checklist item O-10                           |
| **Decision** | PO 2026-12-03: done in-house by BFP, no outside team                                               |
| **Method**   | OWASP Web Security Testing Guide (WSTG) v4.2, with [checklist.md](checklist.md) as the control map |
| **Status**   | Plan ready. **Test not yet run.** §7 and §8 are empty until it is                                  |
| **Updated**  | 2026-12-04                                                                                         |

## 1. Pass criteria

The release may go ahead (pre-release review in [checklist.md §3](checklist.md#3-pre-release-review)) when:

1. Every planned test in §5 has a result (Pass, Finding ID, or N/A with a reason).
2. No **Critical** or **High** finding is open. Each fix is retested by the tester, not the developer.
3. Every **Medium** finding is fixed, or the PO accepts it in writing with a fix date.
4. **Low** and informational findings are logged with an owner.
5. `npm audit --omit=dev` shows no high or critical issues on the release commit.

Severity uses CVSS 4.0 base score: Critical 9.0–10, High 7.0–8.9, Medium 4.0–6.9, Low 0.1–3.9. The
tester may raise a severity where the iSUPPORT context makes it worse (for example, any read of
another office's tickets is at least **High**, whatever the score, because it breaks SC-006).

## 2. Team and independence

- **Tester:** a BFP ICT staff member who did not write iSUPPORT code. If none is available, a developer
  may test, but a second person reviews every "Pass" in §5 for the Authorisation and Session rows.
- **Fixer:** the development team. **Approver:** the PO.
- Findings are confidential until closed: keep this file's §8 in the repo only after the fix is
  released; until then track open findings in a private channel and put only the ID here.

## 3. Scope

**In scope**

- The web app and API (`/api/v1`) on a **staging** server set up from the [runbook](../ops/runbook.md)
  exactly as production: same OS family, Caddy with TLS, `NODE_ENV=production`, clamd on, SMTP to a
  test mailbox.
- The server itself: open ports, TLS configuration, Caddy headers, PostgreSQL and clamd not reachable
  from outside.
- Source code review of the areas in §5.9, and dependency audit.

**Out of scope**

- **Production**, and any real personnel data. Staging uses seeded and made-up data only.
- Denial-of-service and load beyond the rate-limit checks in §5 (load is covered by T142/T147).
- Social engineering and physical security of the hosting site.
- The VPS provider's and BFP network's infrastructure beyond the iSUPPORT host.

**Rules of engagement:** written go-ahead from the PO before starting, with the test window and the
tester's source IP; the hosting contact is told the window; destructive tests (mass deletes, filling
the disk) only after a staging database snapshot; stop and report at once if real personnel data, a
production credential, or a way into another BFP system is found.

## 4. Preparation

- Staging accounts, one per role, across **two regions** (to test office scope): requester, station
  requester, agent, team lead, triage, management, auditor, system owner, admin (with two-step
  verification), each in region 1 and region 2. Plus one **deactivated** user.
- Tickets in each region, with internal notes and attachments, so cross-scope reads have targets.
- Tools (all free):

| Tool                                   | Use                                                      |
| -------------------------------------- | -------------------------------------------------------- |
| OWASP ZAP (or Burp Suite Community)    | Proxy, spider, active scan, manual request tampering     |
| `nmap`                                 | Open ports and services on the host                      |
| `testssl.sh`                           | TLS versions, ciphers, certificate, HSTS                 |
| `curl` / the browser's developer tools | Hand-made requests, cookies, headers                     |
| `sqlmap` (targeted, low risk level)    | Confirm or rule out injection on any parameter ZAP flags |
| EICAR test file, crafted files         | Malware scan and file-type checks                        |
| `npm audit`, `gitleaks`                | Vulnerable dependencies, secrets committed to the repo   |
| An authenticator app                   | Two-step verification tests                              |

## 5. Test plan

The WSTG ID is in brackets. Write the result in the **Result** column: Pass, a finding ID (§8), or
N/A with a reason.

### 5.1 Information gathering and configuration [WSTG-INFO, WSTG-CONF]

| #   | Test                                                                                                                        | Result |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1.1 | `nmap` all TCP ports: only 80 (redirect) and 443 open; PostgreSQL 5432 and clamd 3310 not reachable from outside            |        |
| 1.2 | `testssl.sh`: TLS 1.2+ only, no weak ciphers, valid certificate, HTTP→HTTPS redirect, HSTS present (O-2)                    |        |
| 1.3 | Headers on HTML, API and download responses: CSP, `frame-ancestors 'none'`, `nosniff`, HSTS, no `X-Powered-By` or versions  |        |
| 1.4 | No source maps, `.env`, `.git`, backups or directory listings served; unknown paths return the app's 404, not a stack trace |        |
| 1.5 | Error responses (bad JSON, huge body, wrong types) use the error envelope with no stack, SQL or file paths [ERRH-01/02]     |        |
| 1.6 | HTTP methods: `OPTIONS`, `TRACE` and unlisted methods are refused; CORS does not allow other origins                        |        |

### 5.2 Identity and authentication [WSTG-IDNT, WSTG-ATHN]

| #   | Test                                                                                                                                                                                                                       | Result |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 2.1 | Sign-in, forgot password and reset give identical answers and similar timing for known and unknown emails (account enumeration)                                                                                            |        |
| 2.2 | Lockout after 5 failures for 15 minutes; 10 attempts a minute per IP; check both with a script, and that `X-Forwarded-For` can't bypass it                                                                                 |        |
| 2.3 | Reset link: single use, expires, dies when a new one is sent, bound to the account; token not in logs or `Referer`                                                                                                         |        |
| 2.4 | Password policy enforced by the API, not just the form (12–128, common passwords and own email refused)                                                                                                                    |        |
| 2.5 | Two-step verification for admins: cannot reach admin pages or APIs before enrolling or before the code step; codes not reusable within their window; recovery codes single-use; brute force of the 6-digit code is limited |        |
| 2.6 | Deactivated user: cannot sign in, and their existing sessions stop working at once                                                                                                                                         |        |
| 2.7 | Forced password change (first sign-in) cannot be skipped by calling other APIs directly                                                                                                                                    |        |

### 5.3 Session management [WSTG-SESS]

| #   | Test                                                                                                                | Result |
| --- | ------------------------------------------------------------------------------------------------------------------- | ------ |
| 3.1 | Cookies: `HttpOnly`, `Secure`, `SameSite=Strict`, sensible `Path`; no tokens in URLs or local storage               |        |
| 3.2 | Access JWT: changing the payload, `alg: none`, an expired token, or a token signed with another key are all refused |        |
| 3.3 | Refresh token reuse: replaying an old refresh token ends the whole session                                          |        |
| 3.4 | Sign-out, password change and deactivation end sessions on every device                                             |        |
| 3.5 | CSRF: a write from another origin, without the CSRF token, or with another session's token is refused               |        |
| 3.6 | Session fixation: the session identifier changes at sign-in                                                         |        |
| 3.7 | Inactivity: record the observed behaviour for O-1 (no idle timeout); the PO's decision decides Pass or Finding      |        |

### 5.4 Authorisation [WSTG-ATHZ] (highest priority)

Run each with the region 1 and region 2 accounts. Anything a user can read or change outside their role
or office is at least **High** (SC-006).

| #   | Test                                                                                                                                           | Result |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 4.1 | IDOR on tickets: read, reply, change status, assign a ticket of another office or another requester by ID and by reference                     |        |
| 4.2 | IDOR on attachments: download, delete, or attach to another ticket a file that belongs to someone else (`/attachments/:id/download`, `DELETE`) |        |
| 4.3 | IDOR on notifications, users, offices, teams, settings and audit records by ID                                                                 |        |
| 4.4 | Vertical escalation: a requester calls staff, triage, admin and audit APIs; an agent calls admin APIs; an auditor tries any write              |        |
| 4.5 | Requesters never get internal notes or staff-only events, from the detail API, lists, notifications, email or exports                          |        |
| 4.6 | Lists, counts, dashboards and search never include or count out-of-scope tickets (compare totals between regions)                              |        |
| 4.7 | Mass assignment: extra fields in bodies (`role`, `officeId`, `status`, `requesterId`, `version`) are refused, not applied                      |        |
| 4.8 | Workflow: forbidden status changes (e.g. Closed → In progress by a requester) and stale `version` updates are refused                          |        |
| 4.9 | Admin user management: an admin cannot remove their own last admin role or lock out all admins; role changes are audited                       |        |

### 5.5 Input validation [WSTG-INPV]

| #   | Test                                                                                                                     | Result |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------ |
| 5.1 | Stored XSS in subject, description, replies, names, office and team names, file names; reflected XSS in query parameters |        |
| 5.2 | SQL injection on every list filter, sort and search parameter (ZAP active scan, then `sqlmap` on any hit)                |        |
| 5.3 | User CSV import: formula cells, huge files, wrong encodings, extra columns, duplicate emails                             |        |
| 5.4 | CSV exports: cells starting with `= + - @` are neutralised                                                               |        |
| 5.5 | Email content: header injection through names or subjects; links in emails point only to the configured app URL          |        |
| 5.6 | HTTP parameter pollution and type confusion (arrays or objects where strings are expected)                               |        |

### 5.6 File upload [WSTG-BUSL-08/09]

| #   | Test                                                                                                                            | Result |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 6.1 | EICAR file is refused; with clamd stopped, uploads are refused (fail closed), not accepted unscanned                            |        |
| 6.2 | Type by content: an `.exe` renamed `.png`, an HTML or SVG file with script, a polyglot image; none is accepted or served inline |        |
| 6.3 | Size limit (10 MB default) and file-count limit enforced by the API; a slow or endless upload is cut off                        |        |
| 6.4 | File names with `../`, null bytes, very long names or control characters do not change the storage path and are shown safely    |        |
| 6.5 | Downloads: `Content-Disposition: attachment`, `nosniff`; storage path not guessable; files not reachable outside the API        |        |
| 6.6 | Staged uploads of another user cannot be attached to your ticket; record whether expired staged files remain on disk (O-5)      |        |

### 5.7 Business logic and abuse [WSTG-BUSL]

| #   | Test                                                                                                               | Result |
| --- | ------------------------------------------------------------------------------------------------------------------ | ------ |
| 7.1 | Ticket submission limit per hour holds; the idempotency key stops double submits and cannot be reused across users |        |
| 7.2 | Race conditions: two agents assigning or changing the same ticket at once; two parallel refreshes of one token     |        |
| 7.3 | Reset email limit (3 per 15 minutes) holds and cannot be used to flood another user's inbox                        |        |

### 5.8 Client side [WSTG-CLNT]

| #   | Test                                                                                                                                   | Result |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 8.1 | Clickjacking: the app cannot be framed                                                                                                 |        |
| 8.2 | No sensitive data in local or session storage after sign-out (the app has no service worker); Back after sign-out shows no ticket data |        |
| 8.3 | Open redirect: the return path after sign-in (kept in history state, not the URL) and any link in emails only go to app paths          |        |

### 5.9 Code and dependency review

| #   | Test                                                                                                                               | Result |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 9.1 | `npm audit --omit=dev` on the release commit                                                                                       |        |
| 9.2 | `gitleaks detect` over the whole git history: no secrets                                                                           |        |
| 9.3 | Read every raw SQL call (`$queryRaw`, `$executeRaw`) and confirm it uses tagged-template parameters                                |        |
| 9.4 | Read the visibility rule and the route access declarations (`backend/src/common/security/`, `common/guards/`) against §5.4 results |        |
| 9.5 | Logs on staging after the test: no passwords, tokens, reset links or full emails; security events are present for O-4 alerting     |        |

## 6. Schedule

| Step                                                     | Who          | Target |
| -------------------------------------------------------- | ------------ | ------ |
| Staging built from the runbook, accounts and data seeded | Dev / ICT    |        |
| PO go-ahead with window and source IP                    | PO           |        |
| Testing §5                                               | Tester       |        |
| Findings reported (§8), fixes                            | Tester / Dev |        |
| Retest of every fixed finding                            | Tester       |        |
| Sign-off (§7), checklist O-10 and §3 row ticked          | Tester / PO  |        |

## 7. Sign-off

Build tested (commit): ______ · Staging host: ______ · Window: ______

Findings: Critical __ · High __ · Medium __ · Low __ · Open after retest: __

**Verdict:** ☐ Release may proceed ☐ Blocked. Signed by the tester ______ and the PO ______, on ______.

## 8. Findings

| ID  | Test # | Severity (CVSS 4.0) | Finding (steps to reproduce) | Fix (commit) | Retested by / date | Status |
| --- | ------ | ------------------- | ---------------------------- | ------------ | ------------------ | ------ |
|     |        |                     |                              |              |                    |        |

Each fixed finding also gets an automated regression test in `backend/test/api/` or `e2e/tests/`.
