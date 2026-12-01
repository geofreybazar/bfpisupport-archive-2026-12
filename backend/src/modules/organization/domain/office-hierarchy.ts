import { OFFICE_LEVELS, type OfficeLevel } from '@isupport/shared';

// Pure hierarchy rules (FR-062, R-09). NHQ → Regional → District/Provincial → City/Municipal Station.
const LEVEL_NAMES: Record<OfficeLevel, string> = {
  NHQ: 'National Headquarters',
  REGIONAL: 'Regional Office',
  DISTRICT_PROVINCIAL: 'District/Provincial Office',
  CITY_MUNICIPAL_STATION: 'City/Municipal Fire Station',
};

/** Returns why an office of `level` cannot sit under a parent of `parentLevel`, or null when it can. */
export function checkPlacement(level: OfficeLevel, parentLevel: OfficeLevel | null): string | null {
  if (level === 'NHQ') return parentLevel ? 'National Headquarters has no parent office.' : null;
  if (!parentLevel) return 'Choose a parent office.';
  const expected = OFFICE_LEVELS[OFFICE_LEVELS.indexOf(level) - 1]!;
  return parentLevel === expected
    ? null
    : `A ${LEVEL_NAMES[level]} must sit under a ${LEVEL_NAMES[expected]}.`;
}

/** Rewrites one path when the subtree rooted at `oldRoot` moves to `newRoot`. */
export function rewritePath(path: string, oldRoot: string, newRoot: string): string {
  if (!path.startsWith(oldRoot)) throw new Error(`${path} is not inside ${oldRoot}`);
  return newRoot + path.slice(oldRoot.length);
}

export function checkDeactivation(counts: {
  activeChildren: number;
  activeUsers: number;
}): string | null {
  if (counts.activeChildren > 0) return 'Deactivate or move its child offices first.';
  if (counts.activeUsers > 0)
    return `Move or deactivate its ${counts.activeUsers} active users first.`;
  return null;
}
