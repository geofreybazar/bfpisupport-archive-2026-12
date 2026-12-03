import { Injectable } from '@nestjs/common';
import { env } from '../../config/env.js';
import type { Tx } from '../../prisma/prisma.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

export type AccountMailTemplate = 'PASSWORD_RESET_LINK' | 'PASSWORD_SET_LINK';

export interface AccountMail {
  toUserId: string;
  template: AccountMailTemplate;
  link: string;
}

/**
 * Set and reset password links (FR-065a, R-19), queued on the email outbox; they bypass preferences.
 * Pass the transaction that issued the token so the link is queued only if it commits. Links are
 * never logged. In tests the last messages are also kept in memory so flows can read the link.
 */
@Injectable()
export class AccountMailer {
  readonly sentForTests: AccountMail[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async send(mail: AccountMail, tx?: Tx): Promise<void> {
    if (env().NODE_ENV === 'test') {
      this.sentForTests.push(mail);
      if (this.sentForTests.length > 50) this.sentForTests.shift();
    }
    await this.notifications.account(tx ?? this.prisma, {
      type:
        mail.template === 'PASSWORD_SET_LINK'
          ? 'ACCOUNT_PASSWORD_SET_LINK'
          : 'ACCOUNT_PASSWORD_RESET_LINK',
      userId: mail.toUserId,
      dedupeKey: `${mail.template}:${mail.link.slice(-16)}`,
      link: mail.link,
    });
  }

  linkFor(path: string): string {
    return `${env().APP_ORIGIN}${path}`;
  }
}
