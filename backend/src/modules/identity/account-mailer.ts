import { Injectable } from '@nestjs/common';
import { logger } from '../../common/logging/logger.js';
import { env } from '../../config/env.js';

export type AccountMailTemplate = 'PASSWORD_RESET_LINK' | 'PASSWORD_SET_LINK';

export interface AccountMail {
  toUserId: string;
  template: AccountMailTemplate;
  link: string;
}

/**
 * Transactional account emails (FR-065a, R-19). They bypass notification preferences.
 * shortcut: delivery joins the email outbox when US5 lands (T123/T124). Until then nothing is sent; in
 * tests the last messages are kept in memory so flows can be exercised. Links are never logged.
 */
@Injectable()
export class AccountMailer {
  readonly sentForTests: AccountMail[] = [];

  send(mail: AccountMail): void {
    if (env().NODE_ENV === 'test') {
      this.sentForTests.push(mail);
      if (this.sentForTests.length > 50) this.sentForTests.shift();
      return;
    }
    logger.warn('account email not sent: outbox not built yet', {
      template: mail.template,
      toUserId: mail.toUserId,
    });
  }

  linkFor(path: string): string {
    return `${env().APP_ORIGIN}${path}`;
  }
}
