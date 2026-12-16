# Release 0.1.0: readiness notes

Roadmap M9. Checked on 2026-12-16 against `main` at `38fe1fe`. Nothing was tagged,
released or deployed, and no repository setting was changed. The repository is public.

This preparation assumes that `0.1.0` ships **without** Meta (M7) and YouTube (M8). That
is a working assumption, not a decision: see item 1 of "What the maintainer must do".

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
- [ ] The Workers Free plan is enough: password sign-in, server-rendered pages, image
      upload and the cron run are where its 10 ms CPU limit may bite. Correct the cost
      table in the README either way.
- [ ] Claude connects at `<url>/mcp` and a scheduled post is sent.
- [ ] It takes about 10 minutes.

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

1. Decide whether `0.1.0` ships now, without Meta and YouTube, or waits for them.
2. Run the fresh-account deploy walkthrough above and report any snag.
3. Search `postarella` in the UK IPO, EUIPO and USPTO registers, then confirm the name
   (SPEC section 17 item 1) and whether to buy a domain.
4. Decide whether to add a copyright holder notice (and whether anything under "Already
   visible" should be removed).
5. Decide on a hosted demo (SPEC section 17 item 5; default no).
6. Merge the release preparation, put the date on the `0.1.0` heading in `CHANGELOG.md`,
   then tag `0.1.0` on `main` and publish a GitHub release with that section as its notes.
