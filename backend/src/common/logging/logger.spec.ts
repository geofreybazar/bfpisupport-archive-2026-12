import { describe, expect, it } from 'vitest';
import { redact } from './logger.js';

describe('redact', () => {
  it('removes secrets and personal data at any depth', () => {
    const out = redact({
      email: 'juan@bfp.gov.ph',
      body: { password: 'hunter2', newPassword: 'x', nested: [{ refreshToken: 't' }] },
      headers: { authorization: 'Bearer x', cookie: 'a=b' },
      mfaCode: '123456',
      code: 'P2002',
      path: '/api/v1/auth/sign-in',
    });
    const text = JSON.stringify(out);
    for (const secret of ['juan@bfp.gov.ph', 'hunter2', 'Bearer x', 'a=b', '123456']) {
      expect(text).not.toContain(secret);
    }
    expect(text).toContain('/api/v1/auth/sign-in');
    expect(text).toContain('P2002');
  });
});
