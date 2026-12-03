# Working agreement for coding agents

Project: Postarella. Read `docs/SPEC.md` first, then the roadmap file the maintainer
names. Check `docs/TODO.md` for open items flagged **[Agent]** or **[Operator]**.

Milestone names: M0 is called "the Cheese Knife" (the foundation spike). If the
maintainer says "get started on M0", read `docs/roadmap/v1.md` and begin there.

## Where things live

- `docs/SPEC.md`: the stable contract.
- `docs/roadmap/v1.md`, `docs/roadmap/v2.md`: milestones and checklists.
- `docs/DECISIONS.md`: one entry per non-obvious choice, newest at the bottom.
- `docs/TODO.md`: open work, flagged [Operator] (needs the maintainer) or [Agent].
- `docs/REFERENCES.md`: docs, sources, and upstream issues behind the spec.
- `docs/TECH_STACK.md`: the shared KIFF stack. Managed by pancakes (`.pancakes.json`);
  do not edit it here. Record stack-wide findings in `docs/STACK_NOTES.md` instead
  (stack-note skill).
- `env/.env.schema`: local development values (varlock).
- `.agents/skills/`: task guides (new secret, upgrade dependencies, stack notes, update
  from the template).

## Session rules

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
- Cheese theming lives in dashboard copy and docs only. Code uses plain names.
- TypeScript everywhere. Svelte for the dashboard. No React. No UI kits or client-side
  state libraries without asking.
- When simplicity and correctness conflict, flag the tradeoff in a comment and in your
  reply. Never silently pick either side. No lock-free or clever concurrency.

## Safety

- Never commit credentials. Never log tokens. Never echo secrets in tool results.
- Local development values are yours to create (TECH_STACK module 8.8, newsecret skill).
  Add a new one to `env/.env.schema` as `cache(randomHex(32))`, or as `infisical()` for a
  real outside key, then run `pnpm run env`. Do not ask the maintainer for a
  development secret.
- Production secrets belong to the maintainer. Do not run `void secret` or `void deploy`;
  list what is needed in `docs/TODO.md` as [Operator].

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
