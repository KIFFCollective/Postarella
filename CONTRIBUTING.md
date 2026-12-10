# Contributing to Postarella

Thanks for helping. Postarella is small on purpose, so please open an issue before
starting anything larger than a bug fix. It saves you writing something that will not be
merged.

## Setup

Follow "Run it locally" in the [README](README.md). No cloud account or secret store is
needed to develop or to run the tests.

## Before you open a pull request

- `pnpm run check` passes (format, lint, types and tests). `pnpm run fix` fixes
  formatting.
- `pnpm run build` passes.
- New behaviour has a test. Tests mock `fetch` and never call a real network.
- A database change comes with its migration (`pnpm run db:generate`), committed.
- A non-obvious choice gets one entry at the bottom of `docs/DECISIONS.md`.

## Style

- Simple and readable beats clever and fast: small functions, clear names, comments that
  explain why.
- Business logic lives in `server/services/`. Pages, routes and scheduled jobs stay thin.
- Cheese theming belongs in dashboard copy and docs only. Code uses plain names.
- TypeScript everywhere and Svelte for the dashboard. Please ask before adding a
  dependency, and check that its license is compatible with the AGPL.
- New source files start with `SPDX-License-Identifier: AGPL-3.0-or-later` in a comment.

`AGENTS.md` is the fuller version of these rules, written for AI coding agents. Parts of
it (production secrets and deploys) only apply to the maintainer.

Some files are managed by a shared project template and are overwritten on update, so
please do not edit them here: `docs/TECH_STACK.md`, `scripts/secrets.mjs` and the task
guides in `.agents/skills/` and `.claude/skills/`.

## License of contributions

By contributing you agree that your contribution is licensed under
AGPL-3.0-or-later, like the rest of the project.
