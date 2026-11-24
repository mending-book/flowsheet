## Commands

Use the Node version pinned in `.nvmrc`. CI uses the same file.

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Run the dev server | `npm run dev` |
| Test | `npm test` (one file: `npx vitest run <path>`) |
| Type check | `npm run typecheck` |
| Lint and format check | `npm run lint` (to fix: `npm run format`) |
| Build | `npm run build` |

Before pushing, run the type check, lint, tests, and build: CI runs all four on every pull request.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `mending-book/flowsheet`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each named after its role: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
