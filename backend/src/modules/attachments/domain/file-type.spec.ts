import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { safeDisplayName, sniffFileType } from './file-type.js';

/** A minimal stored (uncompressed) ZIP, enough to stand in for an OOXML package. */
function zip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const nameBuf = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc32(data), 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const contentTypes = (main: string, extra = '') =>
  `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  `<Override PartName="/main.xml" ContentType="${main}"/>${extra}</Types>`;
const OOXML = 'application/vnd.openxmlformats-officedocument';

const bytes = (...b: number[]) => Buffer.from([...b, ...Array(32).fill(0)]);

describe('sniffFileType (FR-005, R-11)', () => {
  it.each([
    ['png', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'shot.png', 'image/png'],
    ['jpeg', bytes(0xff, 0xd8, 0xff, 0xe0), 'photo.jpg', 'image/jpeg'],
    [
      'webp',
      Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), Buffer.alloc(16)]),
      'a.webp',
      'image/webp',
    ],
    ['pdf', Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj'), 'form.pdf', 'application/pdf'],
  ])('detects %s by its signature', (kind, buf, name, mime) => {
    expect(sniffFileType(buf, name)).toEqual({ kind, mimeType: mime });
  });

  it('ignores the declared extension: a PNG named .pdf is still a PNG', () => {
    expect(
      sniffFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), 'x.pdf')?.kind,
    ).toBe('png');
  });

  it.each([
    ['docx', `${OOXML}.wordprocessingml.document.main+xml`, 'report.docx'],
    ['xlsx', `${OOXML}.spreadsheetml.sheet.main+xml`, 'sheet.xlsx'],
    ['pptx', `${OOXML}.presentationml.presentation.main+xml`, 'deck.pptx'],
  ])('detects %s by ZIP plus [Content_Types].xml', (kind, main, name) => {
    const file = zip({ '[Content_Types].xml': contentTypes(main), 'main.xml': '<x/>' });
    expect(sniffFileType(file, name)?.kind).toBe(kind);
  });

  it.each([
    ['docm', 'application/vnd.ms-word.document.macroEnabled.main+xml'],
    ['xlsm', 'application/vnd.ms-excel.sheet.macroEnabled.main+xml'],
    ['pptm', 'application/vnd.ms-powerpoint.presentation.macroEnabled.main+xml'],
  ])('rejects macro-enabled %s', (ext, main) => {
    const file = zip({ '[Content_Types].xml': contentTypes(main) });
    expect(sniffFileType(file, `evil.${ext}`)).toBeNull();
  });

  it('rejects a DOCX that carries a VBA project', () => {
    const file = zip({
      '[Content_Types].xml': contentTypes(
        `${OOXML}.wordprocessingml.document.main+xml`,
        '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>',
      ),
    });
    expect(sniffFileType(file, 'report.docx')).toBeNull();
  });

  it('rejects a plain ZIP and a ZIP with no [Content_Types].xml', () => {
    expect(sniffFileType(zip({ 'a.txt': 'hello' }), 'a.zip')).toBeNull();
    expect(sniffFileType(zip({ 'a.txt': 'hello' }), 'a.docx')).toBeNull();
  });

  it('rejects a Windows executable renamed to .pdf or .txt', () => {
    const exe = Buffer.concat([Buffer.from('MZ\x90\0'), Buffer.alloc(60), Buffer.from('PE\0\0')]);
    expect(sniffFileType(exe, 'invoice.pdf')).toBeNull();
    expect(sniffFileType(exe, 'notes.txt')).toBeNull();
  });

  it('accepts UTF-8 text only as .txt or .log, with no NUL bytes', () => {
    expect(sniffFileType(Buffer.from('Error at 10:02 — naku, nag-crash'), 'app.log')).toEqual({
      kind: 'log',
      mimeType: 'text/plain',
    });
    expect(sniffFileType(Buffer.from('plain notes\n'), 'notes.TXT')?.kind).toBe('txt');
    expect(sniffFileType(Buffer.from('a\0b'), 'notes.txt')).toBeNull();
    expect(sniffFileType(Buffer.from([0x66, 0xff, 0xfe, 0x67]), 'notes.txt')).toBeNull();
    expect(sniffFileType(Buffer.from('<script>alert(1)</script>'), 'page.html')).toBeNull();
    expect(sniffFileType(Buffer.from(''), 'empty.txt')).toBeNull();
  });
});

describe('safeDisplayName', () => {
  it('keeps the base name and strips paths, control and reserved characters', () => {
    expect(safeDisplayName('C:\\Users\\juan\\Report Q3.pdf')).toBe('Report Q3.pdf');
    expect(safeDisplayName('../../etc/passwd')).toBe('passwd');
    expect(safeDisplayName('a<b>c:"d|e?*\u0000\u202e.txt')).toBe('a_b_c__d_e____.txt');
  });

  it('falls back to "file" and caps the length at 200 characters, keeping the extension', () => {
    expect(safeDisplayName('   ')).toBe('file');
    const long = safeDisplayName(`${'x'.repeat(300)}.pdf`);
    expect(long).toHaveLength(200);
    expect(long.endsWith('.pdf')).toBe(true);
  });
});
