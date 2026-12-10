# Working agreement for coding agents

Project: Postarella. Read `docs/SPEC.md` first, then the roadmap file the maintainer
names. Check `docs/TODO.md` for open items flagged **[Agent]** or **[Operator]**.

Milestone names: M0 is called "the Cheese Knife" (the foundation spike). If the
maintainer says "get started on M0", read `docs/roadmap/v1.md` and begin there.

## Where things live

- `docs/SPEC.md`: the stable contract.
- `docs/TECH_STACK.md`: the shared KIFF stack: tools, conventions, commands and known
  traps. Managed by pancakes (`.pancakes.json`); do not edit it here. Record stack
  findings in `docs/STACK_NOTES.md` instead (stack-note skill).
- `docs/roadmap/v1.md`, `docs/roadmap/v2.md`: milestones and checklists.
- `docs/DECISIONS.md`: one entry per non-obvious choice, newest at the bottom.
- `docs/TODO.md`: open work, flagged [Operator] (needs the maintainer) or [Agent].
- `docs/REFERENCES.md`, `docs/ISSUES.md`: sources, and upstream bugs being tracked.
- `env/.env.schema`: local development values (varlock).
- `.agents/skills/`: task guides (new secret, upgrade dependencies, stack notes, update
  from the template).

## Session rules

- Run `pnpm check` to type-check, lint and test in one command, instead of running each tool separately.
- One milestone per session. Do not build ahead.
- Before writing code, restate the plan in under 10 lines and list the VERIFY items
  you will check. Wait for a go-ahead if a decision from SPEC section 17 is involved.
- Read the relevant Void guide page (https://void.cloud/guide/, or the version-matched
  copy in `node_modules/void/docs/`) before using any Void feature. If the docs and
  SPEC disagree, trust the docs and report the difference.
- Check every VERIFY item against current official docs. Report where the spec was wrong.
- If a task seems to need a new dependency, a clever optimization, or a design change,
  stop and ask.
- Use the latest release of every dependency that works with the project, with caret
  ranges. Never pin a version without a reason recorded in `docs/DECISIONS.md` and an
  [Agent] TODO to lift it (TECH_STACK section 3, version policy). hono is held to
  Void's range (TECH_STACK trap 9.33).

## Style

- Simple and readable beats clever and fast. Code should read like a good tutorial:
  small functions, clear names, comments that explain why. No jokes in comments.
- Business logic lives in one service layer (`server/services/`). Entry points such as
  pages, routes and scheduled jobs stay thin.
- Cheese theming lives in dashboard copy and docs only. Code uses plain names.
- TypeScript everywhere. Svelte for the dashboard. No React. No UI kits or client-side
  state libraries without asking.
- When simplicity and correctness conflict, flag the tradeoff in a comment and in your
  reply. Never silently pick either side. No lock-free or clever concurrency.

## Safety

- Never commit credentials. Never print or log secret values, and never echo them in
  tool results.
- `void.lock.json` is not in Git. A new checkout or worktree has none: before deploying
  the existing project, copy it from the maintainer's main checkout
  (docs/release-0.1.0.md, "Deploying the existing project").
- You make, store and deploy secrets yourself; follow the newsecret skill and
  `docs/TECH_STACK.md` module 8.8. Development values go in `env/.env.schema` as
  `cache(randomHex(32, bytes=true))`. Production values live in Infisical
  (`prod:/postarella`): `pnpm run secrets gen NAME`, declare it in `env.ts`, then
  `pnpm run deploy`. Never deploy with plain `void deploy` after adding a key.
- Ask the maintainer only for a credential a person must fetch from another service
  (OAuth client, provider API key), or for a backup of a value already on the Worker.
  Never `gen` a replacement for a name the Worker already has.

## End of session

- Update `docs/DECISIONS.md` (one short entry per non-obvious choice), tick the milestone
  checklist, and update `docs/TODO.md`. Add stack-wide findings to
  `docs/STACK_NOTES.md`. Summarize what is done, what is blocked, and
  what you recommend next.

<!-- The block below is maintained by Void (`void init` / `void prepare`). Leave the
markers in place so Void can update it. -->

<!--injected-by-void-v1.2.1-->
## Void

- This project uses [Void](https://void.cloud), a full-stack Vite framework for Cloudflare Workers with file-based API routing, server-rendered pages, and typed backend services.
- Use Void's CLI and typed APIs. Before working with Void, read the relevant Markdown docs in `node_modules/void/docs/`; start with `guide/quickstart.md` for setup and `reference/cli.md` for commands.

<!--/injected-by-void-->
