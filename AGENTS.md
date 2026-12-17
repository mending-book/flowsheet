## Commands

Use the Node version pinned in `.nvmrc`. Install with `npm ci`.

Before pushing, run `npm run check`: type check, lint, tests, and build, the same script CI runs on every pull request. To fix lint and formatting: `npm run format`. To run one test file: `npx vitest run <path>`.

## URL format

The app writes URL format version 2 and reads every version. Version 2 has two modes (ADR-0015): the address bar's, fast, and Copy link's, short. Version 1 is frozen: every URL the app wrote keeps opening (ADR-0004). The first release that has version 2 freezes it too, both modes. Before changing the Bundle types in `src/bundle.ts` or anything in `src/url/`, read the rules at the top of each `src/url/v*Samples.test.ts`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `mending-book/flowsheet`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels, each named after its role: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
