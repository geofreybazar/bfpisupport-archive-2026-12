import { describe, expect, it } from 'vitest';
import { checkDeactivation, checkPlacement, rewritePath } from './office-hierarchy.js';

describe('checkPlacement (FR-062)', () => {
  it('requires NHQ to have no parent and every other level to sit one below its parent', () => {
    expect(checkPlacement('NHQ', null)).toBeNull();
    expect(checkPlacement('NHQ', 'NHQ')).toMatch(/no parent/);
    expect(checkPlacement('REGIONAL', 'NHQ')).toBeNull();
    expect(checkPlacement('DISTRICT_PROVINCIAL', 'REGIONAL')).toBeNull();
    expect(checkPlacement('CITY_MUNICIPAL_STATION', 'DISTRICT_PROVINCIAL')).toBeNull();
    expect(checkPlacement('CITY_MUNICIPAL_STATION', 'REGIONAL')).toMatch(/District/);
    expect(checkPlacement('REGIONAL', null)).toMatch(/parent/);
  });
});

describe('rewritePath (subtree move)', () => {
  it('replaces the moved office prefix in itself and every descendant', () => {
    expect(rewritePath('/1/2/3/', '/1/2/3/', '/1/5/3/')).toBe('/1/5/3/');
    expect(rewritePath('/1/2/3/9/', '/1/2/3/', '/1/5/3/')).toBe('/1/5/3/9/');
  });

  it('refuses paths outside the moved subtree', () => {
    expect(() => rewritePath('/1/4/', '/1/2/3/', '/1/5/3/')).toThrow();
  });
});

describe('checkDeactivation', () => {
  it('is blocked by active child offices or active users', () => {
    expect(checkDeactivation({ activeChildren: 1, activeUsers: 0 })).toMatch(/child offices/);
    expect(checkDeactivation({ activeChildren: 0, activeUsers: 3 })).toMatch(/3 active users/);
    expect(checkDeactivation({ activeChildren: 0, activeUsers: 0 })).toBeNull();
  });
});
