import { randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { importUserRow, type ImportUserRow, type Role } from '@isupport/shared';
import { parse } from 'csv-parse/sync';
import { toCsv } from '../../../../common/csv/csv.js';
import { ApiError, notFound } from '../../../../common/errors/api-error.js';
import type { Actor } from '../../../../common/security/actor.js';
import type { AuditContext } from '../../../../common/security/audit-context.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { recordAudit } from '../../../audit/audit.writer.js';
import { AccountMailer } from '../../../identity/account-mailer.js';
import { IdentityProvider } from '../../../identity/identity-provider.js';
import { PasswordTokenService } from '../../../identity/password-token.service.js';
import { isInScope } from '../../domain/office-scope.js';

export const IMPORT_COLUMNS = [
  'lastName',
  'firstName',
  'middleName',
  'rankOrPosition',
  'officeCode',
  'email',
  'contactNumber',
  'roles',
] as const;
const MAX_ROWS = 5000;
const BATCH = 500;
const TTL_MS = 30 * 60_000;

interface ValidRow extends ImportUserRow {
  row: number;
  officeId: number;
}
interface Preview {
  ownerId: string;
  expiresAt: number;
  valid: ValidRow[];
  invalid: { row: number; email: string; reasons: string[] }[];
  result?: { row: number; email: string; status: 'CREATED' | 'SKIPPED'; reason: string }[];
}

/**
 * Two-step personnel import (FR-064, R-19): preview validates every row and writes nothing; commit
 * re-validates and creates users in batches of 500, one transaction and one audit entry per batch.
 * shortcut: previews live in memory for 30 minutes in this one process (R-02); move to a table if scaled out.
 */
@Injectable()
export class UserImportService {
  private readonly previews = new Map<string, Preview>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: IdentityProvider,
    private readonly tokens: PasswordTokenService,
    private readonly mailer: AccountMailer,
  ) {}

  template(): string {
    return toCsv(
      [...IMPORT_COLUMNS],
      [
        [
          'Cruz',
          'Juan',
          'Dela',
          'FO1',
          'R1-D1-S1',
          'juan.cruz@bfp.gov.ph',
          '09171234567',
          'SUPPORT_AGENT',
        ],
      ],
    );
  }

  async preview(actor: Actor, file: Buffer) {
    let records: Record<string, string>[];
    try {
      records = parse(file, {
        columns: true,
        bom: true,
        skip_empty_lines: true,
        trim: true,
        to: MAX_ROWS + 1,
      });
    } catch {
      throw new ApiError('VALIDATION_FAILED', 'This file could not be read as CSV.', {
        fields: [
          { path: 'file', code: 'invalid', message: 'Use the CSV template, saved as UTF-8.' },
        ],
      });
    }
    if (records.length > MAX_ROWS) {
      throw new ApiError('VALIDATION_FAILED', 'Too many rows.', {
        fields: [
          { path: 'file', code: 'too_big', message: `Import at most ${MAX_ROWS} rows per file.` },
        ],
      });
    }
    const { valid, invalid } = await this.validate(actor, records);
    const previewId = randomUUID();
    this.sweep();
    this.previews.set(previewId, {
      ownerId: actor.userId,
      expiresAt: Date.now() + TTL_MS,
      valid,
      invalid,
    });
    return { previewId, validCount: valid.length, invalid };
  }

  private async validate(actor: Actor, records: Record<string, string>[]) {
    const offices = new Map(
      (
        await this.prisma.office.findMany({
          where: { isActive: true },
          select: { id: true, code: true, path: true },
        })
      ).map((o) => [o.code, o]),
    );
    const emails = records.map((r) => (r['email'] ?? '').trim().toLowerCase()).filter(Boolean);
    const existing = new Set(
      (
        await this.prisma.user.findMany({
          where: { email: { in: emails } },
          select: { email: true },
        })
      ).map((u) => u.email.toLowerCase()),
    );
    const seen = new Set<string>();
    const valid: ValidRow[] = [];
    const invalid: Preview['invalid'] = [];

    records.forEach((raw, i) => {
      const row = i + 2; // header is row 1
      const reasons: string[] = [];
      const parsed = importUserRow.safeParse(
        Object.fromEntries(IMPORT_COLUMNS.map((c) => [c, raw[c] ?? ''])),
      );
      if (!parsed.success) {
        reasons.push(
          ...parsed.error.issues.map((iss) => `${String(iss.path[0] ?? 'row')}: ${iss.message}`),
        );
      } else {
        const office = offices.get(parsed.data.officeCode);
        if (!office) reasons.push(`Office code "${parsed.data.officeCode}" not found`);
        else if (!isInScope(actor, office.path))
          reasons.push(`Office "${parsed.data.officeCode}" is outside your scope`);
        if (existing.has(parsed.data.email)) reasons.push('Email already used by another account');
        if (seen.has(parsed.data.email)) reasons.push('Email appears more than once in this file');
        seen.add(parsed.data.email);
        if (!reasons.length && office) valid.push({ ...parsed.data, row, officeId: office.id });
      }
      if (reasons.length) invalid.push({ row, email: (raw['email'] ?? '').slice(0, 254), reasons });
    });
    return { valid, invalid };
  }

  async commit(actor: Actor, ctx: AuditContext, previewId: string) {
    const preview = this.get(actor, previewId);
    if (preview.result) throw new ApiError('CONFLICT', 'This import was already committed.');
    // The same unusable random password for every row: nobody knows it, and each user sets their own via
    // the INITIAL_SET link. Hashing once keeps 5,000 rows from costing 5,000 bcrypt rounds.
    const passwordHash = await this.identity.hashPassword(randomBytes(32).toString('base64url'));
    const result: NonNullable<Preview['result']> = preview.invalid.map((r) => ({
      row: r.row,
      email: r.email,
      status: 'SKIPPED' as const,
      reason: r.reasons.join('; '),
    }));
    const links: { userId: string; token: string }[] = [];

    for (let i = 0; i < preview.valid.length; i += BATCH) {
      const batch = preview.valid.slice(i, i + BATCH);
      await this.prisma.$transaction(async (tx) => {
        const taken = new Set(
          (
            await tx.user.findMany({
              where: { email: { in: batch.map((r) => r.email) } },
              select: { email: true },
            })
          ).map((u) => u.email.toLowerCase()),
        );
        let created = 0;
        for (const r of batch) {
          if (taken.has(r.email)) {
            result.push({
              row: r.row,
              email: r.email,
              status: 'SKIPPED',
              reason: 'Email already used by another account',
            });
            continue;
          }
          const roles = [...new Set<Role>(['REQUESTER', ...r.roles])];
          const user = await tx.user.create({
            data: {
              email: r.email,
              firstName: r.firstName,
              middleName: r.middleName || null,
              lastName: r.lastName,
              rankOrPosition: r.rankOrPosition,
              officeId: r.officeId,
              contactNumber: r.contactNumber || null,
              credential: { create: { passwordHash, mustChangePassword: true } },
              roles: { create: roles.map((role) => ({ role })) },
            },
            select: { id: true },
          });
          links.push({
            userId: user.id,
            token: await this.tokens.issue(tx, user.id, 'INITIAL_SET'),
          });
          result.push({ row: r.row, email: r.email, status: 'CREATED', reason: '' });
          created += 1;
        }
        await recordAudit(tx, {
          ...ctx,
          action: 'USER_IMPORT_BATCH',
          targetType: 'UserImport',
          targetId: previewId,
          officeId: actor.officeId,
          after: { batch: i / BATCH + 1, created, rows: batch.length },
        });
      });
    }
    for (const l of links) {
      await this.mailer.send({
        toUserId: l.userId,
        template: 'PASSWORD_SET_LINK',
        link: this.mailer.linkFor(`/reset-password/${l.token}`),
      });
    }
    preview.result = result.sort((a, b) => a.row - b.row);
    return { importId: previewId, created: links.length, skipped: result.length - links.length };
  }

  /** The downloadable report; cells are guarded against formula injection (FIIS csv.ts). */
  resultCsv(actor: Actor, importId: string): string {
    const preview = this.get(actor, importId);
    if (!preview.result) throw notFound();
    return toCsv(
      ['row', 'email', 'status', 'reason'],
      preview.result.map((r) => [r.row, r.email, r.status, r.reason]),
    );
  }

  private get(actor: Actor, id: string): Preview {
    const p = this.previews.get(id);
    if (!p || p.ownerId !== actor.userId || p.expiresAt < Date.now()) throw notFound();
    return p;
  }

  private sweep(): void {
    const now = Date.now();
    for (const [id, p] of this.previews) if (p.expiresAt < now) this.previews.delete(id);
  }
}
