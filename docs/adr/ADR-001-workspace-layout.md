# ADR-001: npm workspaces with a shared package

- **Status:** Accepted (PO approved plan, 2026-11-25)
- **Source:** research R-01; constitution §IV, §VII

## Context
Constitution §IV requires validation rules shared by client and server to live in one module so they cannot
drift. FIIS uses two independent npm projects and duplicates schemas in the frontend.

## Decision
One repository with npm workspaces: `shared/` (`@isupport/shared`: Zod schemas, enums, permission map,
status/priority metadata, error codes), `backend/`, `frontend/` and `e2e/`. The root holds scripts only.

## Consequences
- Deviates from FIIS's two-project layout; FIIS developers need to know `npm -w <workspace>`.
- `shared` must be built before backend and frontend type-check (`npm run build -w shared`).
- No new tool: npm workspaces ship with npm. pnpm/Turborepo were rejected as unneeded.
