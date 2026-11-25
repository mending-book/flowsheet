## Commands

Use the Node version pinned in `.nvmrc`. Install with `npm ci`.

Before pushing, run `npm run check`: type check, lint, tests, and build, the same script CI runs on every pull request. To fix lint and formatting: `npm run format`. To run one test file: `npx vitest run <path>`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `mending-book/flowsheet`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each named after its role: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
