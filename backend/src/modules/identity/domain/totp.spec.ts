import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  base32Decode,
  base32Encode,
  decryptSecret,
  encryptSecret,
  totp,
  verifyTotp,
} from './totp.js';

// RFC 6238 Appendix B test vectors (SHA-1 seed "12345678901234567890", 8 digits).
const seed = Buffer.from('12345678901234567890');
const vectors: [number, string][] = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130'],
];

describe('TOTP (RFC 6238)', () => {
  it.each(vectors)('matches the RFC vector at T=%i', (t, expected) => {
    expect(totp(seed, new Date(t * 1000), 8)).toBe(expected);
  });

  it('accepts ±1 step of drift and rejects 2 steps or bad input', () => {
    const now = new Date('2026-12-01T00:00:15Z');
    const code = totp(seed, now);
    expect(verifyTotp(seed, code, new Date(now.getTime() + 30_000))).toBe(true);
    expect(verifyTotp(seed, code, new Date(now.getTime() - 30_000))).toBe(true);
    expect(verifyTotp(seed, code, new Date(now.getTime() + 61_000))).toBe(false);
    expect(verifyTotp(seed, 'abcdef', now)).toBe(false);
  });

  it('round-trips base32 and the encrypted secret', () => {
    const secret = randomBytes(20);
    expect(base32Decode(base32Encode(secret))).toEqual(secret);
    const key = randomBytes(32);
    expect(decryptSecret(encryptSecret(secret, key), key)).toEqual(secret);
    expect(() => decryptSecret(encryptSecret(secret, key), randomBytes(32))).toThrow();
  });
});
