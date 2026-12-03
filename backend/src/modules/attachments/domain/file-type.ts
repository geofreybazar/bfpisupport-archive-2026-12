import { inflateRawSync } from 'node:zlib';
import type { Settings } from '@isupport/shared';

// File type by content, never by the declared name or Content-Type (FR-005, R-11). Pure; no I/O.
export type AttachmentKind = Settings['attachment.allowedKinds'][number];

export interface DetectedType {
  kind: AttachmentKind;
  mimeType: string;
}

const OOXML = 'application/vnd.openxmlformats-officedocument';
const OFFICE: [AttachmentKind, string, string][] = [
  ['docx', `${OOXML}.wordprocessingml.document.main+xml`, `${OOXML}.wordprocessingml.document`],
  ['xlsx', `${OOXML}.spreadsheetml.sheet.main+xml`, `${OOXML}.spreadsheetml.sheet`],
  ['pptx', `${OOXML}.presentationml.presentation.main+xml`, `${OOXML}.presentationml.presentation`],
];
// Macro-enabled main parts (.docm/.xlsm/.pptm) and embedded VBA projects are refused.
const MACROS = /macroEnabled|vbaProject/i;

const startsWith = (buf: Buffer, sig: number[], at = 0) => sig.every((b, i) => buf[at + i] === b);

export function sniffFileType(buf: Buffer, originalName: string): DetectedType | null {
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { kind: 'png', mimeType: 'image/png' };
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return { kind: 'jpeg', mimeType: 'image/jpeg' };
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP')
    return { kind: 'webp', mimeType: 'image/webp' };
  if (buf.toString('latin1', 0, 5) === '%PDF-') return { kind: 'pdf', mimeType: 'application/pdf' };
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04])) return sniffOoxml(buf);

  const ext = /\.(txt|log)$/i.exec(originalName)?.[1]?.toLowerCase() as 'txt' | 'log' | undefined;
  if (ext && isPlainText(buf)) return { kind: ext, mimeType: 'text/plain' };
  return null;
}

function isPlainText(buf: Buffer): boolean {
  if (buf.length === 0 || buf.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(buf);
    return true;
  } catch {
    return false;
  }
}

function sniffOoxml(buf: Buffer): DetectedType | null {
  const types = readZipEntry(buf, '[Content_Types].xml');
  if (!types || MACROS.test(types)) return null;
  for (const [kind, main, mimeType] of OFFICE)
    if (types.includes(`"${main}"`)) return { kind, mimeType };
  return null;
}

// [Content_Types].xml is a few KB; anything larger is not a real Office file (and caps zip bombs).
const MAX_ENTRY = 256 * 1024;

/** Reads one entry by name through the ZIP central directory. Null when absent or malformed. */
function readZipEntry(buf: Buffer, name: string): string | null {
  try {
    // End of central directory: last 22 bytes, plus up to 64 KB of comment.
    const from = Math.max(0, buf.length - 22 - 0xffff);
    let eocd = -1;
    for (let i = buf.length - 22; i >= from; i -= 1) {
      if (buf.readUInt32LE(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) return null;
    const count = buf.readUInt16LE(eocd + 10);
    let at = buf.readUInt32LE(eocd + 16);
    for (let n = 0; n < count; n += 1) {
      if (buf.readUInt32LE(at) !== 0x02014b50) return null;
      const method = buf.readUInt16LE(at + 10);
      const compressed = buf.readUInt32LE(at + 20);
      const size = buf.readUInt32LE(at + 24);
      const nameLen = buf.readUInt16LE(at + 28);
      const extraLen = buf.readUInt16LE(at + 30);
      const commentLen = buf.readUInt16LE(at + 32);
      const local = buf.readUInt32LE(at + 42);
      if (buf.toString('utf8', at + 46, at + 46 + nameLen) === name) {
        if (size > MAX_ENTRY || buf.readUInt32LE(local) !== 0x04034b50) return null;
        const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
        const data = buf.subarray(start, start + compressed);
        if (method === 0) return data.toString('utf8');
        if (method === 8)
          return inflateRawSync(data, { maxOutputLength: MAX_ENTRY }).toString('utf8');
        return null;
      }
      at += 46 + nameLen + extraLen + commentLen;
    }
    return null;
  } catch {
    return null;
  }
}

// Control and bidi characters are matched on purpose: they must never reach a header or the UI.
// eslint-disable-next-line no-control-regex
const RESERVED = /[<>:"/\\|?*\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g;

/** A display name safe for headers and the UI: base name only, no control, bidi or reserved characters. */
export function safeDisplayName(name: string): string {
  const base = name.split(/[\\/]/).pop()!.replace(RESERVED, '_').replace(/\s+/g, ' ').trim();
  if (!base || /^[._ ]+$/.test(base)) return 'file';
  if (base.length <= 200) return base;
  const ext = /\.[A-Za-z0-9]{1,8}$/.exec(base)?.[0] ?? '';
  return base.slice(0, 200 - ext.length) + ext;
}
