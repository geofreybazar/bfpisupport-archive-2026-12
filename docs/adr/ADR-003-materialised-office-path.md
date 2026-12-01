# ADR-003: Materialised office path for scope

- **Status:** Accepted (PO approved plan, 2026-11-25)
- **Source:** research R-09; FR-052, FR-062, FR-063

## Context
Scope follows the BFP office hierarchy (NHQ → Region → District/Province → Station). Every list, dashboard
and report must filter by the viewer's subtree, fast, at 300k tickets.

## Decision
`Office.path` stores ancestor ids, e.g. `/1/7/23/`, with a `text_pattern_ops` index. In scope means
`office.path LIKE :actorPath || '%'`. A subtree move rewrites paths in one audited transaction. Tickets keep the
requester's office at submission and join the **current** path, so scope follows the current hierarchy.

## Consequences
- One indexed predicate works at every level. Prisma has no `ltree` support, so `ltree` was rejected.
- Moves are rare and must go through the service that rewrites paths.
