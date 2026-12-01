import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const base = {
  APP_ORIGIN: 'https://isupport.bfp.gov.ph',
  DATABASE_URL: 'postgresql://app@db/isupport',
  JWT_SECRET: 'x'.repeat(40),
  REFRESH_SECRET: 'y'.repeat(40),
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  UPLOAD_DIR: '/var/lib/isupport/uploads',
};

describe('parseEnv', () => {
  it('accepts a valid development environment without a scanner', () => {
    expect(
      parseEnv({ ...base, NODE_ENV: 'development', COOKIE_SECURE: 'false' }).COOKIE_SECURE,
    ).toBe(false);
  });

  it('refuses production without a scanner, with insecure cookies, or on a _test database', () => {
    const run = () =>
      parseEnv({
        ...base,
        NODE_ENV: 'production',
        COOKIE_SECURE: 'false',
        DATABASE_URL: 'postgresql://app@db/isupport_test',
      });
    expect(run).toThrow(/CLAMD_HOST/);
    expect(run).toThrow(/COOKIE_SECURE/);
    expect(run).toThrow(/DATABASE_URL/);
  });

  it('accepts a complete production environment', () => {
    expect(parseEnv({ ...base, NODE_ENV: 'production', CLAMD_HOST: 'clamd' }).NODE_ENV).toBe(
      'production',
    );
  });

  it('never echoes secret values in errors', () => {
    expect(() => parseEnv({ ...base, JWT_SECRET: 'short-secret-value' })).toThrow(/JWT_SECRET/);
    expect(() => parseEnv({ ...base, JWT_SECRET: 'short-secret-value' })).not.toThrow(
      /short-secret-value/,
    );
  });
});
