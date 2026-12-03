import { Injectable } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../../config/env.js';

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** SMTP delivery (R-12). A class token so tests can stand in a failing or recording transport. */
@Injectable()
export class MailTransport {
  private transporter: Transporter | undefined;

  async send(mail: OutgoingMail): Promise<void> {
    const e = env();
    if (!e.SMTP_HOST) throw new Error('SMTP is not configured');
    this.transporter ??= nodemailer.createTransport({
      host: e.SMTP_HOST,
      port: e.SMTP_PORT,
      secure: e.SMTP_PORT === 465,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    await this.transporter.sendMail({ from: e.SMTP_FROM, ...mail });
  }
}
