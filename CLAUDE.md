# Working agreement for Claude Code

Project: Postarella. Read `SPEC.md` first, then the roadmap file the maintainer names.

Milestone names: M0 is called "the Cheese Knife" (the foundation spike). If the
maintainer says "get started on M0", read `docs/roadmap/v1.md` and begin there.

## Session rules

- One milestone per session. Do not build ahead.
- Before writing code, restate the plan in under 10 lines and list the VERIFY items
  you will check. Wait for a go-ahead if a decision from SPEC section 17 is involved.
- Read the relevant Void guide page (https://void.cloud/guide/) before using any Void
  feature. If the docs and SPEC disagree, trust the docs and report the difference.
- Check every VERIFY item against current official docs. Report where the spec was wrong.
- If a task seems to need a new dependency, a clever optimization, or a design change,
  stop and ask.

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

## End of session

- Update `DECISIONS.md` (one short entry per non-obvious choice) and tick the milestone
  checklist. Summarize what is done, what is blocked, and what you recommend next.
