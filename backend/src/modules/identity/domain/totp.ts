import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

// TOTP (RFC 6238, HMAC-SHA1, 30 s, 6 digits) on node:crypto, no OTP library (R-04, R-06).
const STEP_S = 30;
const DIGITS = 6;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(text: string): Buffer {
  const clean = text.replace(/[\s=]/g, '').toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error('Invalid base32');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function hotp(secret: Buffer, counter: number, digits = DIGITS, algorithm = 'sha1'): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac(algorithm, secret).update(msg).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const code = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return code.toString().padStart(digits, '0');
}

export function totp(secret: Buffer, at: Date, digits = DIGITS, algorithm = 'sha1'): string {
  return hotp(secret, Math.floor(at.getTime() / 1000 / STEP_S), digits, algorithm);
}

/** Accepts the current step and ±1 step of clock drift; compares in constant time. */
export function verifyTotp(secret: Buffer, code: string, at = new Date()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const step = Math.floor(at.getTime() / 1000 / STEP_S);
  return [-1, 0, 1].some((d) =>
    timingSafeEqual(Buffer.from(hotp(secret, step + d)), Buffer.from(code)),
  );
}

export const newTotpSecret = (): Buffer => randomBytes(20);

export function otpauthUri(secret: Buffer, account: string): string {
  const label = encodeURIComponent(`iSUPPORT:${account}`);
  return `otpauth://totp/${label}?secret=${base32Encode(secret)}&issuer=iSUPPORT&algorithm=SHA1&digits=6&period=30`;
}

// AES-256-GCM for the stored secret (DM:Credential.mfaSecretEnc), key from MFA_ENCRYPTION_KEY.
export function encryptSecret(secret: Buffer, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(secret), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
}

export function decryptSecret(stored: string, key: Buffer): Buffer {
  const [iv, tag, data] = stored.split('.').map((p) => Buffer.from(p, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', key, iv!);
  decipher.setAuthTag(tag!);
  return Buffer.concat([decipher.update(data!), decipher.final()]);
}
