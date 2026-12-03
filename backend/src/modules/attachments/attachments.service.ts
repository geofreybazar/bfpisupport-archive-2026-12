import { Injectable } from '@nestjs/common';
import { ApiError, invalidField, notFound } from '../../common/errors/api-error.js';
import type { Actor } from '../../common/security/actor.js';
import type { AuditContext } from '../../common/security/audit-context.js';
import { PrismaService, type Tx } from '../../prisma/prisma.service.js';
import { recordAudit } from '../audit/audit.writer.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  canSeeTicket,
  seesStaffView,
  visibilitySelect,
} from '../tickets/domain/ticket-visibility.js';
import { safeDisplayName, sniffFileType } from './domain/file-type.js';
import { MalwareScanner } from './scanner/malware-scanner.js';
import { AttachmentStorage } from './storage/attachment-storage.js';

const STAGED_MS = 24 * 60 * 60 * 1000;

/** Staged upload → sniff → scan → attach on submit; authorised, audited download (FR-005, FR-060, R-11). */
@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly storage: AttachmentStorage,
    private readonly scanner: MalwareScanner,
  ) {}

  async stage(actor: Actor, file: { buffer: Buffer; originalname: string }) {
    const [maxBytes, allowed] = await Promise.all([
      this.settings.get('attachment.maxBytes'),
      this.settings.get('attachment.allowedKinds'),
    ]);
    if (file.buffer.length > maxBytes) {
      throw new ApiError(
        'ATTACHMENT_TOO_LARGE',
        `Files can be up to ${Math.floor(maxBytes / (1024 * 1024)) || 1} MB.`,
      );
    }
    const type = sniffFileType(file.buffer, file.originalname);
    if (!type || !allowed.includes(type.kind)) {
      throw new ApiError('ATTACHMENT_TYPE_NOT_ALLOWED', 'This type of file is not allowed.');
    }
    // A scanner that is down must not block the requester: the file waits for a re-scan (R-11).
    const scan = await this.scanner.scan(file.buffer).catch(() => 'PENDING_SCAN' as const);
    if (scan === 'INFECTED') {
      throw new ApiError('ATTACHMENT_REJECTED', 'This file was blocked because it may be harmful.');
    }
    const { storageKey, sha256 } = await this.storage.put(file.buffer);
    const row = await this.prisma.attachment.create({
      data: {
        uploaderId: actor.userId,
        storageKey,
        sha256,
        originalName: safeDisplayName(file.originalname),
        mimeType: type.mimeType,
        sizeBytes: file.buffer.length,
        scanStatus: scan === 'CLEAN' ? 'CLEAN' : 'PENDING_SCAN',
        stagedExpiresAt: new Date(Date.now() + STAGED_MS),
      },
    });
    return {
      id: row.id,
      name: row.originalName,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      scanStatus: row.scanStatus,
    };
  }

  async deleteStaged(actor: Actor, id: string): Promise<void> {
    const row = await this.prisma.attachment.findFirst({
      where: { id, uploaderId: actor.userId, ticketId: null },
    });
    if (!row) throw notFound();
    await this.prisma.attachment.delete({ where: { id } });
    await this.storage.remove(row.storageKey);
  }

  /**
   * Claims the uploader's clean, unexpired staged files for a ticket (and message), inside the caller's
   * transaction. The conditional update is the claim, so one staged file can never be used twice.
   */
  async attachStaged(
    tx: Tx,
    actor: Actor,
    ids: string[],
    target: { ticketId: string; messageId?: string },
  ): Promise<void> {
    if (!ids.length) return;
    const [perMessage, perTicket] = await Promise.all([
      this.settings.get('attachment.maxPerMessage'),
      this.settings.get('attachment.maxPerTicket'),
    ]);
    if (new Set(ids).size !== ids.length || ids.length > perMessage) {
      throw invalidField('attachmentIds', `Attach up to ${perMessage} files at a time.`);
    }
    const existing = await tx.attachment.count({ where: { ticketId: target.ticketId } });
    if (existing + ids.length > perTicket) {
      throw invalidField('attachmentIds', `A ticket can have up to ${perTicket} files.`);
    }
    const claimed = await tx.attachment.updateMany({
      where: {
        id: { in: ids },
        uploaderId: actor.userId,
        ticketId: null,
        scanStatus: 'CLEAN',
        stagedExpiresAt: { gt: new Date() },
      },
      data: {
        ticketId: target.ticketId,
        messageId: target.messageId ?? null,
        stagedExpiresAt: null,
      },
    });
    if (claimed.count !== ids.length) {
      throw invalidField(
        'attachmentIds',
        'Some files are no longer available or are still being checked. Remove them and upload again.',
      );
    }
  }

  async download(actor: Actor, ctx: AuditContext, id: string) {
    const row = await this.prisma.attachment.findUnique({
      where: { id },
      include: { ticket: { select: visibilitySelect }, message: { select: { kind: true } } },
    });
    if (!row || row.redactedAt) throw notFound();
    const allowed = row.ticket
      ? canSeeTicket(actor, row.ticket) &&
        (row.message?.kind !== 'INTERNAL_NOTE' || seesStaffView(actor, row.ticket))
      : row.uploaderId === actor.userId;
    if (!allowed) throw notFound();
    if (row.scanStatus !== 'CLEAN') {
      throw new ApiError('CONFLICT', 'This file is still being checked. Try again later.');
    }
    const data = await this.storage.read(row.storageKey);
    await this.prisma.$transaction((tx) =>
      recordAudit(tx, {
        ...ctx,
        action: 'ATTACHMENT_DOWNLOADED',
        targetType: 'Attachment',
        targetId: row.id,
        after: { ticketId: row.ticketId, name: row.originalName },
      }),
    );
    return { data, name: row.originalName, mimeType: row.mimeType };
  }
}
