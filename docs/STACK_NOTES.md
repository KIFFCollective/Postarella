# Stack notes

Findings from this project that may apply to every project on the stack: traps, fixes,
version facts. One dated entry each, newest at the bottom. The stack maintainer collects
these into the master `TECH_STACK.md`; do not edit `docs/TECH_STACK.md` here, because
`pancakes update` replaces it.

Format: `- YYYY-MM-DD: what happened, what fixed it, versions involved.`

- 2026-12-03: `pancakes update` (pancakes 0.1.0, template 35cdfb2) crashed with
  "SyntaxError: Expected double-quoted property name in JSON" after it wrote conflict
  markers into `package.json`: `printMissingDependencies` parses the file without
  checking for markers. The merge itself and the new `.pancakes.json` ref were already
  written, so resolving the conflicts by hand was enough.
- 2026-12-03: `pancakes update` removed `CLAUDE.md` ("unchanged locally"). Claude Code
  reads `CLAUDE.md`, not `AGENTS.md`, so a project that only has `AGENTS.md` loses its
  agent rules in Claude Code. Postarella kept its `CLAUDE.md` (`@AGENTS.md`). The
  template should keep shipping it.
- 2026-12-03: The template's `AGENTS.md` Safety section still says "Production secrets
  and deploys belong to the maintainer. Do not set production secrets or deploy", which
  contradicts module 8.8 and the newsecret skill. Postarella rewrote it; the template
  needs the same change.
- 2026-12-03: `pnpm install` does not install a pre-commit leak scan (module 8.8 calls it
  optional and not installed by the template), although the onboarding instructions
  expected it. Run `pnpm exec varlock scan --install-hook` once per clone, or add it to
  the template's setup steps.
- 2026-12-03: Without a terminal, `void deploy` applies pending D1 migrations without
  asking ("Using fallback value in non-interactive context: yes"), after saving a D1
  restore point and printing the `void db restore --bookmark=...` command (Void 1.12.2).
  An agent's `pnpm run deploy` therefore migrates production: review and commit every
  migration before deploying.
- 2026-12-03: The first deploy after moving to Void 1.11+ with Better Auth's OAuth
  provider stopped with "Schema drift detected": the plugin's unique index on
  `oauthClientResource (clientId, resourceId)` had never been generated. `void db
  generate` writes the one-line migration. Related to trap 9.30.
- 2026-12-03: `pnpm run deploy` always runs `secrets push`, which needs
  `INFISICAL_CLIENT_ID`. Open source projects on the stack need a documented deploy
  path for people without Infisical (`void secret put` per value, then `void deploy`),
  or push could skip itself with a warning when no Infisical credentials are set.
