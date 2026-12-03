# Privacy Impact Assessment inputs (T145)

|             |                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| **For**     | The BFP Data Protection Officer, who owns the PIA (NFR-001, Data Privacy Act of 2012, RA 10173)          |
| **Status**  | Draft inputs from the development team. Describes the system **as built** (P1); P2/P3 marked _(planned)_ |
| **Updated** | 2026-12-03                                                                                               |

The development team describes the facts here: what personal data iSUPPORT holds, where it goes, who
can see it, and how it is protected. The DPO judges the risks and decides retention, the privacy
notice and the answers to the questions in §7.

## 1. Purpose and people

- **Purpose:** BFP personnel report problems with BFP information systems and ICT service, and support
  teams handle them. Management sees workload and performance figures.
- **Data subjects:** BFP personnel with accounts (design load about 35,000). Also, anyone whom a
  requester or staff member mentions in a ticket's text or attachments. iSUPPORT has no public portal,
  and anonymous submission is not supported.
- **Personal information controller:** BFP. **Processors** depend on hosting: the VPS provider during
  the first phase, then BFP's own on-premises server (§4).

## 2. Data inventory

| Data                                                                                                   | Where it is kept                                | Why                                              | Comes from                                     |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------ | ---------------------------------------------- |
| Name, rank or position, office, unit, official email, contact number (optional)                        | `User`                                          | Identify requesters and staff; route and contact | Administrator entry or CSV import of personnel |
| Roles and team memberships                                                                             | `UserRole`, `TeamMember`                        | Decide what each person may see and do           | Administrator                                  |
| Password (bcrypt hash only), lockout counters, MFA secret (encrypted), recovery codes (hashed)         | `Credential`, `MfaRecoveryCode`                 | Sign-in security                                 | The user                                       |
| Session tokens (hashed), browser user-agent                                                            | `RefreshToken`                                  | Keep people signed in; end stolen sessions       | The user's browser                             |
| Ticket subject, description, replies, internal notes                                                   | `Ticket`, `Message`                             | The support request and its handling             | Requester and staff, **free text**             |
| Attachments (screenshots, documents, logs)                                                             | Files in `UPLOAD_DIR`, metadata in `Attachment` | Evidence of the problem                          | Requester and staff                            |
| Ticket history: who did what and when                                                                  | `TicketEvent`                                   | Accountability, the requester's timeline         | The system                                     |
| In-app notifications and queued emails (reference number, event, status, link only)                    | `Notification`, `EmailOutbox`                   | Tell people about their tickets and accounts     | The system                                     |
| Audit trail: user ID, a hash of the email, action, before and after values, **IP address**, request ID | `AuditEntry`                                    | Security and accountability (FR-060)             | The system                                     |
| Application logs (passwords, tokens and emails are blanked out)                                        | Server log files                                | Troubleshooting                                  | The system                                     |
| _(planned P3)_ Satisfaction rating and comment                                                         | `SatisfactionRating`                            | Service quality                                  | Requester                                      |

**Free text is the main risk.** A requester may type or attach anything: health details in a leave
system complaint, ID numbers, screenshots of other people's records. The form warns them not to include
passwords and to blur personal information in screenshots. Staff who see such content can redact it;
the redaction is recorded in the audit trail (FR-041, PO-4).

## 3. Who can see what

Full detail: [authorization-matrix.md](../../specs/001-isupport-core/contracts/authorization-matrix.md).
Checked on the server for every request, and tested for every route.

| Role                     | Sees                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Requester (everyone)     | Their own tickets only, without internal notes or staff-only history. Not even their own office's tickets |
| Support Agent, Team Lead | Tickets of their teams, including internal notes                                                          |
| Triage Officer           | Tickets of their office and the offices below it                                                          |
| System Owner             | Tickets about the systems their office owns                                                               |
| Management               | Read-only: tickets and figures for their office and below                                                 |
| Administrator            | Personnel records, roles, settings; tickets of their office and below, read-only except redaction         |
| Auditor                  | The audit trail (read-only) and tickets of their office and below, read-only                              |

A ticket outside a person's scope does not exist for them (the server answers "not found"). Nobody,
including administrators, can edit or delete the audit trail or the ticket history through the app,
and the database refuses it too.

## 4. Data flows

```text
Personnel ──HTTPS──▶ iSUPPORT server ──▶ PostgreSQL database (all records)
Administrator CSV ─▶      │          ──▶ UPLOAD_DIR (attachment files)
                          │          ──▶ ClamAV (scans each upload, on the same server)
                          ├──▶ SMTP relay ──▶ personnel's official email (reference, status, link only)
                          └──▶ backups (database + UPLOAD_DIR, daily, NFR-006)
```

- **Email** never carries a ticket's subject, description, messages or attachments. It carries the
  reference number, the event and status, and a link that needs sign-in.
- **Hosting (PO-3):** first on a VPS from an outside provider, then on BFP's on-premises Windows Server 2019. During the VPS phase the provider can physically reach the data; see §7.
- **Migration:** moving from the VPS to on-premises means copying the database, the attachment files
  and the backups, then wiping the VPS and its backups.
- No other system receives iSUPPORT data in release 1, and external vendors get no access.

## 5. Retention: to be decided

Release 1 deletes nothing automatically (spec assumption, pending the BFP records officer and the DPO).

| Data                                    | Kept now                                            | Decision needed                                   |
| --------------------------------------- | --------------------------------------------------- | ------------------------------------------------- |
| Tickets, messages, history, attachments | Indefinitely                                        | Years after closure; attachments possibly shorter |
| Personnel accounts                      | Deactivated, never deleted (history needs the link) | Whether to anonymise long-departed personnel      |
| Audit trail                             | Indefinitely                                        | Years (security and legal holds)                  |
| Notifications and sent emails           | Indefinitely                                        | Probably months                                   |
| Expired session and password tokens     | Indefinitely                                        | Days; a cleanup job is easy                       |
| Uploads never attached to a ticket      | Files stay on disk (known gap, security O-5)        | Delete after 24 hours                             |
| Application logs                        | Depends on the server's log rotation                | Days to months                                    |
| Backups                                 | Set in the hosting runbook (T146)                   | Period, and deletion of backups past it           |

## 6. Security measures

Summarised from [docs/security/checklist.md](../security/checklist.md): HTTPS only; passwords hashed;
lockout and rate limits; MFA for administrators; sessions that end on sign-out, password change and
deactivation; scope checks on every request; malware scanning of uploads; an append-only audit trail;
logs that leave out secrets and emails; an in-house penetration test before go-live (T176).

## 7. Questions for the DPO

1. **Privacy notice:** the new-ticket form links to a privacy notice that is still a placeholder page.
   Please supply the wording (FR-006).
2. **Retention:** the periods in §5.
3. **VPS phase:** where is the provider's data centre (in or outside the Philippines)? Is a data
   processing or outsourcing agreement with the provider needed, and is the database disk encrypted?
4. **Lawful basis:** is processing personnel data for internal ICT support covered by employment and
   official functions, or is anything else needed?
5. **Sensitive personal information** in free text and attachments: is the warning on the form plus
   staff redaction enough, or should certain categories be refused?
6. **Data-subject requests and breaches** are handled outside iSUPPORT (spec assumption). The audit
   trail can show who viewed or changed a record and when. Is that enough to support them?
7. **Session timeout** (security O-1): people stay signed in for up to 7 days today, which matters on
   shared station computers. The recommended limits are 30 minutes idle and 12 hours total.
8. **NPC registration:** does iSUPPORT need registering with the NPC as a data processing system?
