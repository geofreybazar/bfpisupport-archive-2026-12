import { describe, expect, it } from 'vitest';
import { childPath, isInScope, officeScopeWhere } from './office-scope.js';

const nhq = { officePath: '/1/' };
const region7 = { officePath: '/1/7/' };

describe('office scope', () => {
  it('includes the office itself and its descendants', () => {
    expect(isInScope(region7, '/1/7/')).toBe(true);
    expect(isInScope(region7, '/1/7/23/112/')).toBe(true);
    expect(isInScope(nhq, '/1/9/40/')).toBe(true);
  });

  it('excludes siblings, ancestors, and ids that share a prefix digit', () => {
    expect(isInScope(region7, '/1/8/')).toBe(false);
    expect(isInScope(region7, '/1/')).toBe(false);
    expect(isInScope(region7, '/1/70/')).toBe(false);
  });

  it('builds the matching Prisma predicate and child paths', () => {
    expect(officeScopeWhere(region7)).toEqual({ path: { startsWith: '/1/7/' } });
    expect(childPath(null, 1)).toBe('/1/');
    expect(childPath('/1/7/', 23)).toBe('/1/7/23/');
  });
});
