# Release 0.1.0: readiness notes

Roadmap M9. Checked on 2026-12-16 against `main` at `38fe1fe`. Nothing was tagged,
released or deployed, and no repository setting was changed. The repository is public.

**Decided 2026-12-17:** `0.1.0` ships **without** Meta (M7) and YouTube (M8), and without a
hosted demo. It has Bluesky, Mastodon, Discord and X. Meta and YouTube move to later
releases.

## Verified without a new Cloudflare account

- Clean clone of the public repository, following "Run it locally": install, `pnpm run
  env`, local migrations (8), `pnpm run check` (211 tests; 2 lint warnings in a test
  file) and `pnpm run build` all pass.
- Against that clone's dev server: the first sign-up succeeds, a second account is refused,
  and all 18 steps of `pnpm run smoke:mcp` pass (OAuth, consent, MCP tools, pages). This
  needed a fix to the smoke script. On a cold dev server the first run can fail while Vite
  bundles dependencies.
- Void 1.14.0 source: `void secret put` works before the first deploy.
- X prices and Workers Free limits in the README match the current official pages.
- Not verified: anything on Cloudflare itself (see the walkthrough below), and posting to
  the real networks, which was last proven in M4 to M6.

## Secrets scan: nothing found

- 2026-12-09: gitleaks 8.30.1 over all branches and pull request refs (111 commits). Its 8
  findings are all test fixtures: obviously fake keys in `test/`.
- 2026-12-16: a pattern search over the commits since then, and over the logs of the 111
  workflow runs that GitHub still serves (public now), found no credentials. gitleaks was
  not rerun.
- GitHub secret scanning and push protection are on, with no open alerts.
- No `.env`, key or database file was ever committed (only `env/.env.schema`).

## Dependency licenses: compatible with AGPL-3.0-or-later

From `pnpm licenses list` on 2026-12-16, on Windows.

| License                                        | Notes                              |
| ---------------------------------------------- | ---------------------------------- |
| MIT, MIT-0, ISC, BSD-2/3-Clause, BlueOak       | Permissive                         |
| 0BSD, CC0, Unlicense                           | Public domain style                |
| Apache-2.0, and "MIT OR Apache-2.0"            | Compatible with GPL version 3      |
| MPL-2.0 (`lightningcss`)                       | Compatible; build tool only        |
| LGPL-3.0-or-later (`libvips`, through `sharp`) | Compatible; local development only |
| AGPL-3.0-or-later (`@kiffcollective/ui`)       | Same license                       |

Check again after upgrades.

## Before making it public: what is left

The repository is already public.

**Done:** private vulnerability reporting, secret scanning and push protection are on, so
the links in `SECURITY.md` and the issue templates work. CI logs were checked (above).

**Moot unless history is rewritten** (not recommended; none of it is a credential):

- Commit history carries author email addresses.
- Old commits hold `void.lock.json`, with the Cloudflare account ID and D1 database ID.

**Already visible; change only if you want to:**

- `docs/DECISIONS.md` and `docs/roadmap/v1.md` link to test posts, including Discord
  server and channel IDs.
- `package.json` names the Infisical project ID, which is useless without credentials.
- `docs/TECH_STACK.md`, `docs/STACK_NOTES.md` and the skill folders are shared KIFF
  material.
- Old branches, including trials, are still there.

**Still open:** `LICENSE.md` and the file headers name no copyright holder.

## Fresh-account deploy walkthrough

Follow the README's "Deploy" section on a Cloudflare account that has never run
Postarella. It has not been run: the steps come from Void's docs and source. Watch for:

- [ ] R2 has to be enabled first, and may want a payment method.
- [ ] A new account may be asked to choose a `workers.dev` subdomain.
- [ ] `void secret put CREDENTIALS_KEY` works before the Worker exists (Void creates a
      placeholder Worker that the first deploy replaces).
- [ ] With no `void.lock.json`, the deploy creates D1, R2, the cron trigger and
      `BETTER_AUTH_SECRET`.
- [ ] A second `pnpm exec void deploy` also succeeds. With preview URLs off it checks the
      new version through `CLOUDFLARE_WORKERS_SUBDOMAIN`.
- [ ] The Workers Free plan is enough. Sign-in is the likeliest failure (see "Workers Free
      plan CPU limit" below). Try it on Free first, and correct the README cost table
      either way.
- [ ] Claude connects at `<url>/mcp` and a scheduled post is sent.
- [ ] It takes about 10 minutes.

## Workers Free plan CPU limit

Not measured: no deploy was made. This is what reading the code and the Cloudflare docs
shows, on 2026-12-17.

- The limit: Workers Free allows 10 ms of CPU time for each request and each cron run.
  Waiting on `fetch()` or D1 does not count. Cloudflare says an average Worker uses about
  2.2 ms and that Workers doing authentication or server-side rendering "typically use
  10-20 ms" (Workers limits page). Cloudflare also lets an isolate go over the limit now
  and then; only repeated overruns end a request.
- Sign-in is the main risk. Void's own password hasher (`voidAuthPassword` in
  `void/dist/better-auth-shared-*.mjs`, which `auth.ts` inherits from `defaults`) calls
  `node:crypto` `scrypt` with N=16384, r=16, p=1. Void builds with `nodejs_compat`, so this is
  the Workers implementation, and CPU spent in it counts. It runs once per sign-in, not per
  page view, and once at the first sign-up.
- Measured on 2026-12-18 on a developer laptop, with the workerd 1.20261207.1 binary (the
  Workers runtime, no Cloudflare account): scrypt N=16384, r=16 takes about **33 ms** per
  request, against 0.7 ms for an empty handler. Node 26 took about 50 ms. For comparison in
  workerd: scrypt N=16384, r=8 17 ms; N=4096, r=8 5 ms; PBKDF2-SHA256 100,000 rounds 25 ms.
  These are request times on a local CPU, not CPU time on Cloudflare, so treat them as
  "about three times the limit". Sign-in is expected to fail on Free with error 1102.
  No other password hash fits in 10 ms at a sensible cost. Details and options:
- The cron run is probably fine. It sends at most 5 deliveries and stays under 40 outbound
  requests (`routes/internal/dispatch.ts`), and nearly all of its time is spent waiting on
  networks and D1. It does create the Better Auth object every minute, and a run with a
  token refresh does more work, so it could still go over in rare runs.
- Pages and the MCP route verify a session or token on each request. Each of those is a
  few ms at most, with more when the server renders a page, so a page view sits close to
  the limit.
- The cron trigger limit (5 per account) is fine: Postarella uses one.

What to do: the Operator deploys to a fresh Free account and signs in, reading the CPU
time of the sign-in request with `pnpm exec void project logs` (start it before signing
in). If sign-in fails with Cloudflare error 1102, upgrade to Workers Paid ($5 a month) and
sign in again. Recommended for 0.1.0: keep scrypt and state that Workers Paid is needed.
Lowering the scrypt cost, or replacing it with a fast keyed check for the single owner, is
a security change and needs a decision first, so nothing was changed.

## Name clearance

`docs/research/name-clearance.md` has the detail. On 2026-12-16 `postarella` was still
unregistered on npm and as `.com`, `.app` and `.dev`. The trademark registers (UK IPO,
EUIPO, USPTO) could not be searched by an agent.

## Deploying the existing project

`void.lock.json` stopped being committed after `8e79005`. It is not a secret, but it names
the maintainer's account and database.

**Pulling that change deletes the file** from a checkout that had it unchanged. (With local
changes to it, Git refuses to pull; copy the file aside first.) Put it back with:

```sh
git show 8e79005:void.lock.json > void.lock.json
```

Git now ignores it, so it stays. A new clone or worktree has none: copy it from a checkout
that does, which is also the newer copy if a deploy has changed it since.

Restore it **before** `pnpm run deploy`. If it is lost altogether, Void 1.13.1's source
shows that `void deploy` asks which account to use, adopts the D1 database and R2 bucket by
name (`postarella-db`, `postarella-storage`) and writes a new file; this has not been run.
In that case run `pnpm exec void deploy` once before using `pnpm run deploy`, whose secrets
step reads the Worker name from the file. Choosing the wrong account creates a second,
empty deployment.

## What the maintainer must do

1. (Decided 2026-12-17: ships without Meta and YouTube.)
2. Run the fresh-account deploy walkthrough above and report any snag.
3. Search `postarella` in the UK IPO, EUIPO and USPTO registers, then confirm the name
   (SPEC section 17 item 1) and whether to buy a domain.
4. Decide whether to add a copyright holder notice (and whether anything under "Already
   visible" should be removed).
5. Decide on a hosted demo (SPEC section 17 item 5; default no).
6. Merge the release preparation, put the date on the `0.1.0` heading in `CHANGELOG.md`,
   then tag `0.1.0` on `main` and publish a GitHub release with that section as its notes.
