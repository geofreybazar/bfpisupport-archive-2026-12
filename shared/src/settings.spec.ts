import { describe, expect, it } from 'vitest';
import { SETTING_DEFAULTS, SETTING_KEYS, SETTING_SCHEMAS } from './settings.js';

describe('settings', () => {
  it('has a valid default for every key', () => {
    for (const key of SETTING_KEYS) {
      expect(SETTING_SCHEMAS[key].safeParse(SETTING_DEFAULTS[key]).success, key).toBe(true);
    }
  });

  it('rejects out-of-range values', () => {
    expect(SETTING_SCHEMAS['ticket.reopenWindowDays'].safeParse(0).success).toBe(false);
    expect(SETTING_SCHEMAS['attachment.allowedKinds'].safeParse(['exe']).success).toBe(false);
  });
});
