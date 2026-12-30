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
- 2026-12-03: Services can be tested against real SQL without a new dependency: Void's
  `createDb(binding)` accepts any object with D1's `prepare`/`bind`/`all`/`raw`/`run`/
  `first`/`batch`/`withSession`, so a 40-line stand-in over Node's `node:sqlite` plus the
  committed migrations works in Vitest (Postarella `test/support/database.ts`, Void
  1.12.2, Node 26.14). Pass the Drizzle client into services instead of importing `db`.
- 2026-12-03: `pnpm run <script> -- <arg>` passes the `--` through to the script (pnpm
  12.16), unlike npm. Scripts that read `process.argv[2]` get `--`; write
  `pnpm run <script> <arg>` in docs.
- 2026-12-03: A failed Void page action still answers 200 with the field errors in the
  page data at Void 1.12.2 (trap 9.19 VERIFY: still true).
- 2026-12-03: `void db migrate` fails locally if a table or index was created earlier by
  `void db push` ("index ... already exists"). `void db reset --yes` rebuilds the local
  D1 from migrations; it never touches the remote database.
- 2026-12-03: `Intl.Segmenter` (grapheme counting) works in workerd under `vp dev`
  (Void 1.12.2), so text limits can count graphemes without a library.
- 2026-12-03: On Windows, Python's `json.load(sys.stdin)` decodes piped input as cp1252,
  so multi-byte characters such as emoji are garbled and UTF-8 byte offsets (Bluesky
  facets) look wrong when they are not. Read `sys.stdin.buffer` and decode UTF-8, or set
  `PYTHONIOENCODING=utf-8`, when checking API output in scripts.
- 2026-12-03: `PageParams<"/posts/[id]">` fails type checking ("does not satisfy
  PagePath") until the route types are regenerated. A new dynamic page needs one
  `pnpm run build` (or a dev-server start) before `pnpm run check` passes (Void 1.12.2).
- 2026-12-03: In Git Bash on this machine, `npx void` and `npx varlock` resolve to a
  wrong path (`<path of another checkout>\varlock\bin\cli.js`, MODULE_NOT_FOUND). `pnpm exec void ...`
  and `pnpm exec varlock ...` work.
- 2026-12-03: `void db execute --remote "<sql>"` runs ad hoc SQL against production D1.
  Useful for forcing a failure in a definition-of-done test without touching a secret:
  prefix a stored ciphertext with one character so it cannot be decrypted, then
  `substr(..., 2)` it back.
- 2026-12-03: Nothing that `auth.ts` imports may import `@auth-schema`: Void loads
  `auth.ts` during `vite build` before that alias resolves ("Cannot find module
  '@auth-schema'"). Keep auth-table queries in a separate module that only routes and
  services import (Void 1.12.2).
- 2026-12-03: The server `fetch` from `void/client` works in a scheduled handler and
  calls the app in-process (no network hop), but with no request in scope it uses the
  origin `http://worker.local` in production (`http://localhost` in dev). Anything that
  builds URLs from the request origin then sees plain http; the Better Auth MCP plugin
  throws "MCP resource URL must use HTTPS" for it. Not documented; Void 1.12.2.
- 2026-12-03: Better Auth's `adapter.incrementOne` (1.7.29) guards with the `where`
  clause in SQL, so a column that is NULL never matches `lt` and `NULL + 1` stays NULL.
  New plugin columns added by a migration without a default start as NULL; normalise
  them first. The memory adapter hides this; test guarded updates on SQLite too.
- 2026-12-03: In a Bash heredoc fed to Python, Unicode escapes (backslash-u) in a
  Python string become the real characters in the written file, and later shell edits
  may strip the backslashes. Use the Edit tool for source that must keep escapes.
- 2026-12-03: `void project logs` (a live tail) shows scheduled job failures as
  "Worker event - exception" with the error; healthy cron runs show only "Worker event -
  ok". Tail for a little over a minute after a deploy to check a cron.
- 2026-12-07: workerd 1.20261123.1 (installed by Void 1.12.2) does not know the
  `fetch_redirect_error` flag ("No such compatibility flag") and rejects
  `redirect: "error"` ("'error' won't be implemented since it does not make sense at the
  edge"). Production supports it since 2026-11-28 (default from compatibility date
  2026-12-22). Use `redirect: "manual"` until local workerd catches up.
- 2026-12-07: A plain workerd config with no `internet` service allows only public
  addresses and checks the resolved address (`localtest.me` was refused). Local dev
  setups that allow private networks behave differently, so SSRF tests must say which
  network settings they ran with.
- 2026-12-07: Production probe (throwaway Worker, compatibility date 2026-12-01):
  Worker `fetch` answers 403 "error code: 1003" for every IP address URL, public ones
  included, and 530 "error code: 1016" for names that resolve to loopback, private or
  link-local addresses. These come back as responses, not thrown errors. `connect()`
  refuses the same targets and Cloudflare addresses. `startTls({
  expectedServerHostname })` is ignored in production (the certificate is checked
  against the IP), although open source workerd honours it. None of this is
  documented. Details: Postarella `docs/research/r1-safe-fetch.md`.
- 2026-12-07: A fresh git worktree has no `.void/project.json` (gitignored), so
  `void deploy` and `void secret` say "Not logged in. Run `void account login` first"
  even though `void auth status --platform cloudflare` shows a working Cloudflare
  login. Copying `.void/project.json` (`{"platform":"cloudflare"}`) and
  `.void/cloudflare.json` from the main checkout fixed it (Void 1.13.1). The message
  points at the wrong fix.
- 2026-12-07: `void dev` on Void 1.13.1 can fail with "Worker var NAME conflicts with a
  Cloudflare binding of the same name" for a value declared in `env.ts` (Postarella
  `docs/ISSUES.md`).
- 2026-12-07: Void inferred the R2 binding from `import { storage } from "void/storage"`
  in `routes/` and `pages/`, and the first deploy created bucket `<worker>-storage`
  without asking; `void.lock.json` gained the `r2_buckets` entry.
- 2026-12-08: Drizzle (through `void/db`) writes a column in a `sql` template without
  its table name when the query reads one table, and with it when the query joins.
  In a correlated subquery such as `(select ... from deliveries earlier where
  earlier.post_id = ${deliveries.postId})`, the unqualified form silently means
  `earlier.post_id`. Write the outer column out by hand (`"deliveries"."post_id"`).
  Found by a test in Postarella M6.
- 2026-12-12: TECH_STACK says to set `database.readReplication: false` unless the app is
  written for replicas. Postarella leaves it unset (void 1.14.0): its database started with
  replication off, omitting the option keeps that, and `false` would override another
  deployer's own setting. Only its dispatcher reads from the primary. A project whose
  database may already have replicas should still follow TECH_STACK.
- 2026-12-29: On a new checkout or in CI, `void secret list` and `put` (so `secrets push`) fail with "Not logged in. Run `void account login` first." even for a direct Cloudflare app: they have no `--platform` flag and read only the ignored `.void/project.json` (void 1.20.0). Fix: write `{"platform":"cloudflare"}` there before `scripts/secrets.mjs`. The template should do this itself.
