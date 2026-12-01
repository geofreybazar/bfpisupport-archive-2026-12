import type { Actor } from '../../../common/security/actor.js';

// Scope is the actor's office subtree, matched by materialised-path prefix (FR-052, FR-063, R-09).

/** True when `officePath` is the actor's office or one of its descendants. */
export function isInScope(actor: Pick<Actor, 'officePath'>, officePath: string): boolean {
  return officePath.startsWith(actor.officePath);
}

/** Prisma `where` fragment for an `office` relation, served by the `path text_pattern_ops` index. */
export function officeScopeWhere(actor: Pick<Actor, 'officePath'>): {
  path: { startsWith: string };
} {
  return { path: { startsWith: actor.officePath } };
}

/** Builds a child office path from its parent's path and its own id. */
export function childPath(parentPath: string | null, id: number): string {
  return `${parentPath ?? '/'}${id}/`;
}
