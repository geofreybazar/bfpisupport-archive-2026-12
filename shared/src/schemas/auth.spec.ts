import { describe, expect, it } from 'vitest';
import { passwordProblem } from './auth.js';

describe('passwordProblem (FR-065)', () => {
  it('requires 12 characters', () => {
    expect(passwordProblem('short-pass1')).toMatch(/12/);
    expect(passwordProblem('a long passphrase')).toBeNull();
  });

  it('rejects common passwords regardless of case', () => {
    expect(passwordProblem('Password1234')).toMatch(/common/);
  });

  it('rejects the email as the password', () => {
    expect(passwordProblem('Juan.Cruz@bfp.gov.ph', 'juan.cruz@bfp.gov.ph')).toMatch(/email/);
  });

  it('has no composition rules', () => {
    expect(passwordProblem('correct horse battery staple')).toBeNull();
  });
});
