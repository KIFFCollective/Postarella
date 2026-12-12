# Release 0.1.0: readiness notes

Roadmap M9. Checked on 2026-12-09 against `main` at `4d1877e`. Nothing was tagged,
published, deployed, rotated or made public.

## Secrets scan: nothing found

- gitleaks 8.30.1 over all branches and pull request refs (111 commits). Its 8 findings
  are all test fixtures: obviously fake 64-character keys made by repeating 16 characters
  in `test/`.
- A second pattern search over the same history for Discord webhook URLs, app passwords,
  long tokens, 64-character hex keys and prefixed tokens found only placeholders and one
  made-up app password in `test/bluesky.test.ts`.
- Pull request and issue descriptions, comments and reviews: nothing found.
- No `.env`, key or database file was ever committed (only `env/.env.schema`).
- Not covered: CI logs, which also become visible when the repository does.

## Dependency licenses: compatible with AGPL-3.0-or-later

From `pnpm licenses list` (251 installed packages), plus the other-platform builds listed
in `pnpm-lock.yaml`.

| License                                        | Notes                              |
| ---------------------------------------------- | ---------------------------------- |
| MIT, MIT-0, ISC, BSD-2/3-Clause, BlueOak, CC0  | Permissive                         |
| Apache-2.0, and "MIT OR Apache-2.0"            | Compatible with GPL version 3      |
| MPL-2.0 (`lightningcss`)                       | Compatible; build tool only        |
| LGPL-3.0-or-later (`libvips`, through `sharp`) | Compatible; local development only |

Every direct runtime dependency is MIT or Apache-2.0. Check again after upgrades.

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

## Left for the Operator

### Before making the repository public

Decide whether each of these is acceptable to publish. None is a credential.

- Commit history carries your work email address as the author of many commits.
- Git history still holds old copies of `void.lock.json`, with the Cloudflare account ID
  and D1 database ID. The file is no longer committed.
- `docs/DECISIONS.md` and `docs/roadmap/v1.md` link to test posts, including Discord
  server and channel IDs.
- `package.json` names the Infisical project ID.
- `docs/TECH_STACK.md`, `docs/STACK_NOTES.md` and the skill folders are shared KIFF
  material and mention other KIFF projects.
- All branches become visible, including old trials. Delete the ones you do not want.
- `LICENSE.md` and the headers name no copyright holder. Add a notice if you want one.

After making it public, turn on **private vulnerability reporting** (`SECURITY.md` and
the issue templates point to it), secret scanning and push protection.

### Fresh-account deploy walkthrough

Follow the README's "Deploy" section on a Cloudflare account that has never run
Postarella. It has not been run: these steps come from Void's docs and source. Watch for:

- [ ] R2 has to be enabled first, and may want a payment method.
- [ ] A new account may be asked to choose a `workers.dev` subdomain.
- [ ] `void secret put CREDENTIALS_KEY` works before the Worker exists (Void creates a
      placeholder Worker that the first deploy replaces).
- [ ] With no `void.lock.json`, the deploy creates D1, R2, the cron trigger and
      `BETTER_AUTH_SECRET`.
- [ ] The Workers free plan is enough: password sign-in and image upload are the likely
      places to hit its CPU limit. If not, correct the cost table in the README.
- [ ] Claude connects at `<url>/mcp` and a scheduled post is sent.
- [ ] It takes about 10 minutes.

### Name clearance (a decision, not yet made)

- npm: `postarella` was not registered on 2026-12-09.
- GitHub: a repository search for "postarella" showed no public results.
- [ ] Domains (for example `postarella.com`, `.app`, `.dev`): not checked.
- [ ] Trademarks (UK IPO, EUIPO, USPTO) and a general web search: not checked.
- [ ] Confirm the name (SPEC section 17 item 1). The package is `private`, so nothing is
      published to npm.

### Release

- [ ] Decide whether `0.1.0` waits for M7 (Meta) and M8 (YouTube). The roadmap puts it at
      the end of M9, after both.
- [ ] Then set the version in `package.json` and `server/safe-fetch.ts` (`USER_AGENT`),
      tag `0.1.0` and publish the release.
