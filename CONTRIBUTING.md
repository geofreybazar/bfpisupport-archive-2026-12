# Contributing to iSUPPORT

- Follow the Spec Kit flow in `.specify/memory/constitution.md`. No code without an approved spec and task.
- Work on feature branches only. `main` changes only through review.
- Commit messages use [Conventional Commits](https://www.conventionalcommits.org/): `feat(tickets): …`,
  `fix(auth): …`, `docs: …`, `test: …`, `chore: …`.
- Before calling work done, run the quality gate and show its output:
  `npm run lint && npm run typecheck && npm test && npm run test:api && npm run build`.
- Pin dependency versions exactly. A new dependency needs a written reason (constitution §VII).
- Mark deliberate shortcuts in code as `shortcut: <limit>, <when to upgrade>`.
