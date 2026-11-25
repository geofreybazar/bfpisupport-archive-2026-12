# API Conventions: BFP iSUPPORT

| | |
|---|---|
| **Status** | Approved by PO 2026-11-25 |
| **Applies to** | Every endpoint in [rest-api.md](rest-api.md) |

## Transport and auth
- The base path is `/api/v1`. The server is HTTPS only, with HSTS and the helmet defaults plus a strict
  CSP: `default-src 'self'`, with no inline scripts.
- **Cookies** (R-05):
  - `access_token` lasts 15 minutes and is httpOnly; Secure; SameSite=Strict; Path=/api
  - `refresh_token` lasts 7 days and is httpOnly; Secure; SameSite=Strict; Path=/api/v1/auth
  - `csrf_token` is readable by script, SameSite=Strict
- **CSRF** (R-07): every `POST`, `PUT`, `PATCH` and `DELETE` must send `X-CSRF-Token` equal to the
  `csrf_token` cookie, and `Origin` must equal `APP_ORIGIN`. A failure returns 403 `CSRF_INVALID`.
- **Deny by default** (R-08): every route declares `@Public()` or `@RequirePermission(p)`. The auth
  column in rest-api.md lists that declaration.
- **Validation:** bodies, queries and params are validated by Zod schemas from `@isupport/shared`. The
  schemas are `.strict()`, so unknown keys fail with 400 `VALIDATION_FAILED`.

## Error envelope (constitution §IV)

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Some fields need attention.",
    "requestId": "01JD…",
    "fields": [{ "path": "subject", "code": "too_small", "message": "Enter at least 5 characters." }],
    "current": null
  }
}
```

`fields` appears only for validation errors. `current` appears only for `TICKET_CHANGED`, and carries
the latest ticket DTO. Clients branch on `code` and never on `message`. Messages are safe for users and
hold no internals, stack traces or SQL.

| HTTP | code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | A Zod failure, with `fields[]` |
| 401 | `TOKEN_EXPIRED` | The access token is missing or expired; the client refreshes once (FIIS contract) |
| 401 | `UNAUTHENTICATED` | The refresh failed, or the session was revoked |
| 401 | `INVALID_CREDENTIALS` | Sign-in failed. The same code is used for an unknown user and a wrong password |
| 403 | `ACCOUNT_LOCKED` | The account is locked; carries `retryAfterSeconds` |
| 403 | `PASSWORD_CHANGE_REQUIRED` | The user must change their password first; only routes marked `@AllowPendingPasswordChange` work |
| 403 | `MFA_REQUIRED` / `MFA_ENROLLMENT_REQUIRED` | A second factor is needed, or must be set up (FR-065b) |
| 403 | `FORBIDDEN` | The user **can see** the record but lacks the permission for this action, for example a requester adding an internal note |
| 403 | `CSRF_INVALID` | The CSRF token or origin check failed |
| 404 | `NOT_FOUND` | The record does not exist **or is out of scope** (FR-063). The two cases cannot be told apart |
| 409 | `TICKET_CHANGED` | `expectedVersion` is stale (R-13); `current` holds the latest DTO |
| 409 | `INVALID_TRANSITION` | The action is not allowed from the ticket's current status |
| 409 | `CONFLICT` | A unique constraint failed, for example a duplicate email |
| 410 | `REOPEN_WINDOW_EXPIRED` | The client offers "Create related ticket" instead (edge case: stale reopen) |
| 413 | `ATTACHMENT_TOO_LARGE` | |
| 415 | `ATTACHMENT_TYPE_NOT_ALLOWED` | The detected type is not on the allow-list |
| 422 | `ATTACHMENT_REJECTED` | Malware was found; the file is quarantined |
| 429 | `RATE_LIMITED` | Carries a `Retry-After` header |
| 500 | `INTERNAL` | The response carries only the `requestId`; details are logged server-side without PII |

**403 versus 404 rule:**
- Visibility is checked **first**. If the record is invisible to the user, the answer is 404.
- If the user can see it but may not perform the action, the answer is 403.

## Lists
- Query: `page` (1-based), `pageSize` (default 25, maximum 100), `sort` (an allow-listed field, with a
  `-` prefix for descending), plus filters per endpoint.
- Response: `{ "items": [...], "page": 1, "pageSize": 25, "total": 1284 }`.

## Representations
- Times are ISO-8601 UTC strings. The client formats them in Asia/Manila (R-16).
- Ticket ids in URLs are the **reference number** (`/tickets/ISP-2026-000123`), as in IA §1. They do not
  reveal personal data, and the scope check applies on every lookup.
- **Requester projection (FR-069a, FR-041):**
  - `assignee` is omitted
  - `team` is shown by `{ name }` only
  - internal notes and staff-only events are excluded
  - `needsTriage`, `priority` reasoning and `version` are kept
- Free text is returned raw and **rendered as text** by the client. The client never uses
  `dangerouslySetInnerHTML` (XSS).

## Idempotency and concurrency
- Every ticket workflow mutation body carries `expectedVersion` (R-13).
- `POST /tickets` accepts an optional `Idempotency-Key` header, valid for 24 hours per user, so a retried
  submission on a poor mobile connection does not create a duplicate.
