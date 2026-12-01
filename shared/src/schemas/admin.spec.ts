import { describe, expect, it } from 'vitest';
import { contactNumber, createUserInput, importUserRow } from './admin.js';

describe('admin schemas', () => {
  it('accepts PH mobile and landline numbers only', () => {
    for (const ok of ['09171234567', '+639171234567', '0917 123 4567', '02-8123-4567']) {
      expect(contactNumber.safeParse(ok).success, ok).toBe(true);
    }
    for (const bad of ['12345', 'call me', '+1 555 123 4567']) {
      expect(contactNumber.safeParse(bad).success, bad).toBe(false);
    }
  });

  it('rejects fields FR-066 does not allow', () => {
    const r = createUserInput.safeParse({
      email: 'a@bfp.gov.ph',
      firstName: 'Ana',
      lastName: 'Cruz',
      rankOrPosition: 'FO1',
      officeId: 1,
      birthDate: '1990-01-01',
    });
    expect(r.success).toBe(false);
  });

  it('parses import rows with ;-separated roles', () => {
    const r = importUserRow.parse({
      lastName: 'Cruz',
      firstName: 'Ana',
      rankOrPosition: 'FO1',
      officeCode: 'r1-d1',
      email: 'Ana.Cruz@BFP.gov.ph',
      roles: 'support_agent; team_lead',
    });
    expect(r).toMatchObject({
      officeCode: 'R1-D1',
      email: 'ana.cruz@bfp.gov.ph',
      roles: ['SUPPORT_AGENT', 'TEAM_LEAD'],
    });
  });
});
