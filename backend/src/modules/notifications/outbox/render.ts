import { isAccountEvent } from '../domain/resolve-recipients.js';
import type { NotificationType } from '@isupport/shared';

// W15c: minimal plain text plus simple HTML. Only allow-listed payload fields are read (FR-042).
export interface EmailPayload {
  referenceNumber?: string;
  event: string;
  category?: string;
  status?: string;
  link?: string;
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function renderEmail(type: NotificationType, p: EmailPayload) {
  const account = isAccountEvent(type);
  const subject = p.referenceNumber
    ? `[iSUPPORT] ${p.referenceNumber}: ${p.event}`
    : `[iSUPPORT] ${p.event}`;
  const lines = account
    ? [
        p.event + '.',
        ...(p.link
          ? ['', 'Use this link once. It expires soon:', p.link]
          : ['', 'If this was not you, contact your administrator now.']),
      ]
    : [
        `Ticket ${p.referenceNumber} (${p.category}) has an update: ${p.event}.`,
        ...(p.status ? [`Status: ${p.status}`] : []),
        '',
        `View the ticket: ${p.link}`,
        '',
        'You are receiving this because you are involved in this ticket.',
      ];
  const footer = 'Do not reply to this email; replies are not read. Sign in to respond.';
  const text = ['BFP iSUPPORT', '', ...lines, '', footer].join('\n');
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#0f172a">
<p style="font-weight:bold;color:#1b3a6b">BFP iSUPPORT</p>
${lines
  .filter(Boolean)
  .map((l) =>
    p.link && l.endsWith(p.link)
      ? `<p><a href="${esc(p.link)}">${esc(l.replace(p.link, '').trim() || 'Open link')}</a></p>`
      : `<p>${esc(l)}</p>`,
  )
  .join('\n')}
<p style="color:#475569;font-size:12px">${esc(footer)}</p></body></html>`;
  return { subject, text, html };
}
