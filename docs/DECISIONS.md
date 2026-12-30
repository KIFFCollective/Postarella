# Decisions

One short entry per non-obvious choice. Newest at the bottom.

This is a log, so old entries are not rewritten: where two disagree, the later one
holds. On 2026-12-07 the milestones were renumbered, so "M5" and "M6" in earlier
entries mean YouTube and open source readiness, now M8 and M9.

## Contents

Entries are grouped by the date they were written, oldest first. Where two entries
disagree, the later one holds.

| Date       | What was decided                                                               |
| ---------- | ------------------------------------------------------------------------------ |
| 2026-10-23 | Name, auth approach, toolchain, stack choices, M0 pins                         |
| 2026-11-01 | `global_fetch_strictly_public`, M0 done, Void upgrade, line endings            |
| 2026-11-02 | Rate limits stored in D1                                                       |
| 2026-11-26 | `Temporal` dropped                                                             |
| 2026-12-01 | UUID source, X optional and token encryption, CI, Void upgrade                 |
| 2026-12-02 | Moved to the KIFF template                                                     |
| 2026-12-03 | Infisical secrets, M1 Bluesky, M2 Mastodon, M3 X connection                    |
| 2026-12-04 | `pnpm check`, CI triggers                                                      |
| 2026-12-07 | Agent upstream rule, M3 done, R1 safe fetch, M4 media, R2 order, M6 real tests |
| 2026-12-08 | M5 Discord done, M6 threads (with the M6 real tests dated 2026-12-07)          |
| 2026-12-09 | Self-hosting commands, SPDX headers, `void.lock.json` not committed            |
| 2026-12-10 | Version policy, Void 1.14.0                                                    |
| 2026-12-11 | Custom domain, preview URLs off, KIFF UI kit                                   |
| 2026-12-12 | D1 replication, text override errors, `tlds`, file names that look like links  |
| 2026-12-16 | Fallow ratchet in CI                                                           |
| 2026-12-17 | Route rename, docs layout, new tests, smoke scripts, wording                   |

## 2026-10-23

- 2026-10-23: Project name is Postarella (working title). M0 is called the Cheese Knife.
- 2026-10-23: Semantic Versioning. First release is `0.1.0` (end of M6). Dependencies
  pinned to exact versions, upgraded deliberately with an entry here. Package manager: npm.
- 2026-10-23: MCP auth uses Better Auth's `mcp()` plugin with `jwt()`, not
  `oauthProvider()`. Spec v0.2 called `mcp()` deprecated; Better Auth 1.7 docs
  (better-auth.com/docs/plugins/mcp) recommend it for MCP servers. (Client
  registration: see the DCR entry below.)
- 2026-10-23: Owner-only sign-up uses a `databaseHooks.user.create.before` hook, not
  `disableSignUp`, because the hook also covers social sign-in and still lets the first
  owner through.
- 2026-10-23: Native Void app with `@void/svelte`, not SvelteKit, because Void-managed
  auth is not available in framework mode (void.cloud/guide/app-types).
- 2026-10-23: Toolchain is Vite+ (Vitest, Oxlint, Oxfmt via `vp`), because it is Void's
  default and one tool replaces several. Types: TypeScript 7 via `vp check`.
  Validation: `zod`. Dates: `Temporal`. IDs: UUID v7.
- 2026-10-23: Dropped `svelte-check` (supports TypeScript <= 6 only). `.svelte` files are
  not type-checked for now; revisit when it supports TypeScript 7.
- 2026-10-23: Maintainer flagged X as the trickiest network; M3 starts with a provider
  review before any code.
- 2026-10-23: Claude registers via open DCR, not CIMD, for now. CIMD needs an SSRF-safe
  fetcher, and Better Auth's only fetcher uses Node DNS pinning that Workers cannot
  provide. Research item R1 (before M4) covers CIMD and `upload_media` together.
  `@better-auth/cimd` removed until then.
- 2026-10-23: MCP handler uses `createMcpHandler`'s default `legacy: 'stateless'`, not
  the docs' `'reject'`, so clients still on the 2025 protocol can connect.
- 2026-10-23: Pinned at M0: void 1.2.1, @void/svelte 1.2.1, svelte 5.57.2, vite-plus
  1.4.0, typescript 7.0.2, better-auth 1.7.12 (+ @better-auth/mcp and
  @better-auth/oauth-provider 1.7.12), @modelcontextprotocol/server 2.3.1, zod 4.6.7,
  hono 4.13.13. All MIT or Apache-2.0 (AGPL compatible). `.npmrc` sets `save-exact`.
- 2026-10-23: `@better-auth/oauth-provider` is a direct dependency because the dashboard
  imports its client plugin (it carries the signed OAuth query through sign-in and
  consent). Same version as `mcp()` uses.
- 2026-10-23: Routes reach the Better Auth instance through `c.get("__voidAuth")`, an
  undocumented Void 1.2.1 internal, wrapped in `server/void-auth.ts` only. Needed by
  `requireMcpAuth` and the discovery route. Ask Void for a public accessor; recheck on
  every Void upgrade.
- 2026-10-23: Void only forwards `/api/auth/*` to Better Auth, so
  `routes/.well-known/[...path].ts` passes the OAuth discovery URLs through. The issuer
  is `<origin>/api/auth`; metadata is at `/.well-known/oauth-authorization-server/api/auth`.
- 2026-10-23: The MCP resource URL (token audience) is derived from the request origin,
  so local dev and each deploy work without configuration.
- 2026-10-23: Owner-only rule is "count users, then insert", not atomic. Two sign-ups
  racing on a brand new deploy could both pass. Accepted: the window only exists before
  the owner signs up, right after deploy. Flagged in `server/owner.ts`.
- 2026-10-23: Local imports use explicit `.ts` extensions (`allowImportingTsExtensions`),
  because `void db generate` loads `auth.ts` with Node, which needs them.
- 2026-10-23: Workaround in `vite.config.ts` for a Void 1.2.1 dev bug: its prefix alias
  for `better-auth/client` breaks `better-auth/client/plugins`. An exact alias from a
  later plugin wins. Production builds are unaffected. Upstream: voidzero-dev/void#565
  (open). It also explains the SSR `No such module "workers/runner-worker/file:…"`
  error seen during M0, which was this bug and not a Windows path problem.
- 2026-10-23: Unit tests run without the Void plugins (they start a second dev server
  under Vitest). End-to-end checks use `scripts/smoke-mcp-oauth.ts` against a running
  server, never in CI.
- 2026-10-23: Void issue review. Known upstream:
  - void#565 (open): the `better-auth/client` alias bug above.
  - void#550 / PR void#554 (open): in dev, Void caches `auth.ts` and the files it
    imports (`server/owner.ts`, `server/mcp-resource.ts`). Restart `npm run dev` after
    editing them until #554 ships.
  - PR void#508 (merged before 1.2.1): `routes/.well-known/` routes are discovered.
    Our discovery route relies on it.
    No issue yet for: a public accessor for the Better Auth instance (`__voidAuth`), or
    Vitest failing when `voidPlugin()` is loaded. Candidates to file.
- 2026-10-23: Temporal check deferred to M1, where dates are first used. Worker
  `compatibility_date` is the scaffold's 2026-02-24.

## 2026-11-01

- 2026-11-01: Added the `global_fetch_strictly_public` compatibility flag in
  `void.config.ts`. `requireMcpAuth` verifies tokens by fetching this Worker's own
  `/api/auth/jwks` over HTTP. Without the flag, Cloudflare sends a Worker's fetch to its
  own workers.dev hostname to the origin, which does not exist, so it returned 404
  ("Jwks failed: Not Found") and the MCP route answered 500. With the flag the fetch
  goes through the public front door and reaches the Worker. Cloudflare's MCP
  authorization guide uses the same flag. Rejected: reading the keys in-process, which
  would mean replacing `requireMcpAuth` with Better Auth's lower-level verifier.
- 2026-11-01: M0 done. Deployed to the maintainer's Cloudflare account and connected
  from Claude Code over OAuth; `list_connections` returned an empty list.
- 2026-11-01: Upgraded void and @void/svelte from 1.2.1 to 1.4.0 (exact pins), before
  M1. Void 1.3.0 fixed void#565 (Better Auth client alias) and void#550 / PR #554 (stale
  auth config in dev), so the alias workaround in `vite.config.ts` and the README's
  "restart dev after editing `auth.ts`" note are gone. `__voidAuth` is unchanged in
  1.4.0. Better Auth stays at 1.7.12 (Void needs ^1.7.11; 1.7.15 exists, not taken
  here). Checked: `vp check`, `vp test`, `vp build`, and dev-server requests for the
  pages, discovery URLs, JWKS, the 401 from `/mcp`, and the OAuth provider client module.
- 2026-11-01: Added `.gitattributes` (`* text=auto eol=lf`) and `.editorconfig` (UTF-8, LF,
  two-space indent). Git for Windows sets `core.autocrlf=true`, which checked files out
  with CRLF, and `vp check` then failed on formatting. The repo already stored LF.

## 2026-11-02

- 2026-11-02: Rate limit counts are stored in D1 (`rateLimit: { storage: "database" }`
  in `auth.ts`), so all Worker instances share one count per client IP. Cost: one D1
  write per auth request. Better Auth updates the count with conditional writes and a
  unique key, so concurrent instances don't lose counts. Void turns rate limiting on
  only for deployed requests that have a Cloudflare client IP, so dev never writes to
  the table.

## 2026-11-26

- 2026-11-26: Dropped `Temporal` from the stack; we do not need it. This replaces the
  earlier `Dates: Temporal` choice and the deferred M1 runtime check.

## 2026-12-01

- 2026-12-01: UUID v7 IDs come from the `uuid` package, not a hand-written function.
  Installed when M1 first needs it.
- 2026-12-01: SPEC section 17 items 2 and 3 decided. X is optional at deploy time, and
  stored OAuth tokens are encrypted with `account.encryptOAuthTokens` from M3.
- 2026-12-01: CI on GitHub Actions (`.github/workflows/ci.yml`): `npm ci`, `npm run
  check`, `npm test` on every push and pull request, on the latest Node 24. Node 24 is
  the LTS line and satisfies Void 1.12's minimum (24.22), so the workflow does not need
  to change for that upgrade. Smoke tests stay out of CI.
- 2026-12-01: Upgraded void and @void/svelte 1.4.0 -> 1.12.2, vite-plus 1.4.0 -> 1.8.0
  (`vite` override now `@voidzero-dev/vite-plus-core@8.3.8001`), Better Auth and its
  plugins 1.7.12 -> 1.7.29 (Void needs ^1.7.27), hono 4.13.13 -> 4.13.19 (Void pins
  `>=4.13.19 <4.13.20`). `package-lock.json` was regenerated from scratch: the old one
  pinned better-call 1.4.4 and vitest versions that conflict with the new peers. Void
  1.12 needs Node 24.22+ or 26.12+, so the maintainer moved to Node 26 LTS via nvm and
  CI uses Node 26.
  - `server/void-auth.ts` (the `__voidAuth` read) is gone. Routes and pages call
    `getAuth(c)` from `void/auth` (Void 1.7.0, void#661). `countUsers` moved to
    `server/user-count.ts`.
  - The Void plugins load under Vitest again (void#762, Void 1.8.0), so the
    `VITEST` switch in `vite.config.ts` is gone.
  - CI needs no `.void/tsconfig.json` placeholder: Void 1.6.1 fixed `void prepare` on
    fresh clones.
  - Builds now write to `.cloudflare/`, added to `.gitignore`.
  - Checked: `vp check`, `vp test`, `vp build`, a fresh clone with `npm ci`, and dev
    server requests for the pages, discovery URLs, JWKS, and the 401 from `/mcp`.

## 2026-12-02

- 2026-12-02: Brought Postarella in line with the KIFF Full Stack Cloudflare template
  (adopted with pancakes; `pancakes diff` lists what still differs).
  - npm to pnpm: `pnpm import` kept the locked versions; `package-lock.json` and
    `.npmrc` (`save-exact`) removed; the vite override moved to `pnpm-workspace.yaml`,
    which also overrides drizzle-kit's old esbuild (no 0.18.20 left). CI uses pnpm.
  - Caret ranges instead of exact versions (stack version policy). hono stays at Void's
    range `>=4.13.19 <4.13.20` (TECH_STACK trap 9.33); `server/user-count.ts` imports
    its `Context` type.
  - `void.config.ts` states the live traffic settings (trap 9.22), read from Cloudflare:
    workers.dev and preview URLs on, no routes or custom domains.
  - varlock for local values: `env/.env.schema` holds the smoke-test owner credentials;
    `pnpm run env` writes `.env`, and `smoke:mcp` runs through `varlock run`.
  - `.gitignore` keeps `env/.env.schema`; Oxfmt skips the files pancakes manages.
  - Checked: `pnpm install` from scratch, `vp check`, `vp test`, `vp build`,
    `pnpm peers check`, and `vp dev` (`/` redirects to `/sign-in`).

## 2026-12-03

- 2026-12-03: Moved to the template's Infisical secrets flow (pancakes 49a51d3 ->
  35cdfb2, TECH_STACK module 8.8). Production values live in Infisical
  `prod:/postarella`; `pnpm run deploy` pushes them to the Worker, then runs
  `void deploy`. Agents make and deploy generated keys themselves.
  - `CREDENTIALS_KEY` was not on the Worker, so it was made with `secrets gen`
    (32 bytes, hex) and pushed. `env.ts` checks it is 64 lowercase hex characters with
    zod (already a dependency), because Void's `string()` has no pattern check and a
    wrong-size key should fail at startup, not at the first encryption.
  - `BETTER_AUTH_SECRET` stays as Void made it on the Worker, not backed up in
    Infisical (maintainer's call for now). Losing it signs the owner out and, because
    the `jwt()` plugin encrypts its signing keys with it, breaks token signing until the
    `jwks` table is cleared; every MCP client then authorises again. See `docs/TODO.md`.
  - Kept `preview_urls: true` in `void.config.ts` against the template's `false`: it
    matches the live Worker, and changing traffic settings is a separate decision.
  - Migration `20261203210009_rapid_morlun`: unique index on `oauthClientResource
    (clientId, resourceId)`, declared by Better Auth's OAuth provider. Void 1.11 stopped
    dropping plugin indexes, so the first deploy after the upgrade reported schema
    drift. Applied 2026-12-03; Void saved a D1 restore point first.
  - Installed varlock's pre-commit leak scan (`varlock scan --install-hook`). It lives in
    `.git/hooks`, so each clone needs it once.
- 2026-12-03: M1 (Bluesky and the delivery pipeline).
  - Services take the Drizzle client as their first argument (`server/database.ts`).
    Pages and MCP tools pass Void's `db`; the dispatcher passes
    `createDb(env.DB, { session: "first-primary" })`; tests pass an in-memory database.
  - Tests run services against Node's built-in `node:sqlite` through a small stand-in
    for the D1 binding (`test/support/database.ts`), with every real migration applied.
    No new dependency. Void's docs suggest mocking `void/db`; real SQL was chosen
    because the claim logic is exactly what needs testing.
  - A new Bluesky session is created for every post instead of storing and refreshing
    tokens. Bluesky allows 30 sessions per 5 minutes per account, so the dispatcher
    sends at most 5 deliveries a minute. Tradeoff: a large backlog drains slowly.
  - Sign-in goes to `bsky.social`; writes go to the PDS named in the session's DID
    document (https only), else `bsky.social`. Self-hosted PDS accounts are not
    supported yet (TODO).
  - Only the XRPC error name (for example `RateLimitExceeded`) from Bluesky is kept,
    never its free-text message (SPEC section 12).
  - Saving a successful result happens outside the error handler: if it fails, the row
    stays `sending` and the stuck sweep marks it "may or may not have been published",
    rather than wrongly "failed".
  - `connectBluesky` signs in before storing, so bad credentials are never saved. The
    stored credentials are bound to their network with AES-GCM additional data.
  - `schedule_post` checks every network (available, connected, text limits) before
    writing, then writes the post and its deliveries in one D1 batch.
  - Times are shown in UTC on the Board until the timezone setting arrives (M2).
  - The `media` table waits for M4, and per-network text for M2 (`body_override` exists
    but is unused).
  - Deployed from the `m1` branch on 2026-12-03 so the owner can run the definition of
    done; merge to `main` after review.
- 2026-12-03: M1 definition of done met. Claude called `schedule_post` for a Bluesky post
  with an emoji and a link, two minutes out, on `@kifftest.bsky.social`. The dispatcher
  sent it 28 seconds after its time; `get_post` showed `sent` with the bsky.app URL, and
  Bluesky's public API shows the link facet covering exactly the URL (bytes 59 to 85,
  after a 4-byte emoji), without the trailing full stop.
- 2026-12-03: M2 (Mastodon and slice management).
  - Mastodon uses an access token the owner makes on their instance (scopes
    `read:accounts`, `write:statuses`), entered on the Connections page. The instance's
    limits (`max_characters`, `characters_reserved_per_url`) are read from
    `/api/v2/instance` (fallback `/api/v1/instance`) when connecting and stored in a new
    nullable `connections.config` JSON column. Never assumed to be 500; if unknown,
    scheduling to Mastodon is refused with "reconnect".
  - Mastodon length counting is an approximation of Mastodon's validator: graphemes,
    each http(s) link as the reserved length, `@user@domain` as `@user`. If it disagrees,
    Mastodon answers 422 and the slice fails with a clear message; nothing posts wrongly.
  - Posts use the account's default visibility. No visibility option until someone needs it.
  - The delivery id is sent as Mastodon's `Idempotency-Key` (remembered for an hour), so
    a repeated request cannot double-post. Bluesky has no equivalent.
  - Per-network text is stored in `deliveries.body_override`. An override for a network
    not in the list is refused rather than ignored.
  - Retry sets the slice back to `pending` with `scheduled_at = now`, clears the error,
    and never touches sent slices. Cancel only moves `pending` slices. Both are
    conditional UPDATEs, like the rest of the state machine.
  - Timezone: the browser's timezone is the owner's. Compose converts the
    `datetime-local` value to UTC in the browser; `LocalTime` renders UTC on the server
    and local time after hydration. No timezone setting row, so the planned `settings`
    entry is unused for now.
  - Cancel and Retry buttons live on the post detail page; Board rows link there rather
    than carrying buttons of their own, to keep the Board a simple list.
- 2026-12-03: M2 definition of done met on production. With Mastodon connected
  (the test account), the stored Mastodon ciphertext was given a one-
  character prefix with SQL so it could not be decrypted (the token itself was never
  read or changed). Claude scheduled one post to both networks with different Mastodon
  text. Bluesky sent; Mastodon failed with "credentials could not be read". The prefix
  was removed, `retry_failed` was called with `network: "mastodon"`, and the next run
  sent it (attempts 2). The Bluesky slice kept attempts 1 and its original `updated_at`.
- 2026-12-03: M3 X connection (option D in `docs/research/m3-x-review.md`, chosen by the
  maintainer after three rounds of research).
  - X stays in Better Auth (`socialProviders.twitter`, `linkSocial`, `getAccessToken`,
    `encryptOAuthTokens`). Rejected: Postarella's own X OAuth flow (diverges from Better
    Auth), and `arctic` (deprecated on npm).
  - A small Better Auth plugin, `refreshLock`, serialises token refresh with a lock
    field on `account`, because X refresh tokens are single-use and better-auth#11561
    is open. It is embedded in Postarella and imports nothing from Postarella, so it
    can be offered upstream after M3 (TODO).
  - The cron job reaches Better Auth by calling `/internal/dispatch` in-process through
    Void's server `fetch`. That route accepts only requests carrying a random token
    made once per isolate and held in memory. Checked in dev on 2026-12-03; Void
    documents this `fetch` for rendering and route handlers only, so a Void feature
    request will follow (TODO).
- 2026-12-03: M3 build choices.
  - X's user info gives a placeholder email (`<id>@x.postarella.invalid`, unverified)
    and the provider refuses sign-up, so X can only be linked to the owner, never sign
    anyone in. One `/2/users/me` call per connect (Better Auth's default makes two,
    and each costs money).
  - Health is free: the Check button and the health badge use token refresh only,
    never a paid read. A rejected refresh (400 or 401) marks X unhealthy.
  - When the X token is being refreshed by another request, the delivery is left
    pending and unclaimed and the next cron run picks it up, rather than failing it.
  - X error messages show a status and a short problem type only, never X's free
    text, so nothing unexpected reaches the dashboard or Claude.
  - Internal requests from the cron get an https placeholder MCP resource URL, because
    Void's in-process `fetch` uses `http://worker.local` in production and the MCP
    plugin refuses http. Found on the first production deploy; dev used localhost.

## 2026-12-04

- 2026-12-04: `pnpm check` now runs the unit tests as well, so CI no longer has a separate
  `pnpm test` step.
- 2026-12-04: CI runs on pushes to `main` and on pull requests, so a pull request commit is
  checked once. A branch with no pull request is not checked.

## 2026-12-07

- 2026-12-07: Agents never post, comment or file issues in other projects. They record
  candidates (docs/TODO.md, docs/ISSUES.md) and Operator reports them by hand.
- 2026-12-07: M3 definition of done met on production. Operator connected X. One plain text post scheduled through `schedule_post` for 20:51 UTC
  was sent by that minute's cron run through the in-process `/internal/dispatch` route
  (log: "Delivery <id>: sent."). It
  cost about $0.015 (no link). The Compose link warning ($0.20 instead of $0.015) is in
  the deployed bundle; it was not clicked through in a browser by an agent.
- 2026-12-07: R1 decided by Operator (report: `docs/research/r1-safe-fetch.md`).
  - CIMD will use `@better-auth/cimd` (`metadataProfile: "mcp-2026-07-28"`) with an
    origin allowlist in code, starting with `https://claude.ai`, through
    `isMetadataDocumentUrlAllowed`, and a thin `fetchClientMetadataResource` over the
    global `fetch` that repeats the allowlist and uses `redirect: "manual"`. Open DCR
    stays on as the fallback until the MCP spec removes it. Rejected: a pinning socket
    transport, because production ignores `startTls({ expectedServerHostname })` on a
    socket opened to an IP address and sockets get no answer from `claude.ai`.
  - `upload_media` (M4) fetches with layered checks: https on port 443 only, no IP
    address hosts or special-use names, manual redirects re-checked for up to 3 hops,
    a 15 second timeout, only 200 accepted, JPEG, PNG, GIF or WebP checked by header
    and first bytes, and a 20 MB cap enforced while streaming. Then it stores the
    file in R2 under a server-chosen key. No DNS over HTTPS pre-check: a production
    probe showed `fetch` already refuses IP address URLs (1003) and names that
    resolve to private, loopback or link-local addresses (1016), at connect time.
    That behaviour is observed, not documented, so the code says so in a comment.
  - No separate SSRF-safe fetch library project for now.
- 2026-12-07: M4 (media).
  - Images are stored in R2 under `media/<id>` (Void's default `STORAGE` binding,
    bucket `postarella-storage`) and listed in a new `media` table. The type comes from
    the file's first bytes (`server/media-types.ts`), never a name or header.
  - `upload_media` follows the R1 decision in `server/safe-fetch.ts`. Host checks are
    written in the project (IP literals, RFC 6761 names, `.local`, `.internal`,
    `.home.arpa`, single labels) rather than importing Better Auth's internal
    `classifyHost`, which is not a public export.
  - `PublishJob.media` changed from SPEC 10's `ReadableStream` to items with a lazy
    `read(): Promise<Blob>`. Every network needs a sized body (Bluesky raw body,
    Mastodon and X multipart), and reading one image at a time keeps at most one file
    in memory. SPEC 10 should follow.
  - Every network gets the same images with the same alt text. At most 4 images per
    post on every network (Bluesky's limit; X now allows more). Limits are checked at
    schedule time and never fixed by shrinking: Bluesky 2,000,000 bytes, X 5 MB (simple
    upload), GIF alone on X, X alt text 1000 characters, Mastodon from the instance's
    `media_attachments` config. Connections saved before M4 lack those fields, so
    mastodon.social's values are used until Mastodon is reconnected.
  - Alt text is optional (stored trimmed, up to 2000 characters), editable on the
    Cellar page. On X it costs about $0.005 per image (Media Metadata), so
    `schedule_post` warns; images without alt text make no metadata request.
  - The upload route is the Cellar page's `?upload` action rather than a separate
    `routes/api/` upload endpoint: the dashboard is its only caller. Files are served
    to the signed-in owner only, from `routes/api/media/[id].ts`, with `nosniff` and
    `Content-Disposition: attachment`.
  - The dispatcher now also keeps an estimated request budget of 40 per run
    (2 + 2 per image per delivery), under the Workers free plan's 50 subrequests.
  - An image cannot be deleted while a pending or sending delivery's post uses it.
  - Deployed 2026-12-07, version 875fca4a; migration `20261207215625_vengeful_dazzler`
    (create `media`) applied after Void saved a D1 restore point (bookmark
    `0000002d-0000001d-0000513a-3ecd8f77a8c9ffc7ff80cff09359384b`).
- 2026-12-07: M4 definition of done met on production. One post with the public-domain
  Wikimedia Commons image `Wensleydale_cheese_2.jpg` and alt text, uploaded through
  `upload_media` and scheduled with `schedule_post`, reached all three networks:
  Bluesky, X (about $0.02: post plus alt text) and Mastodon. Post links are not kept
  here.
  - Mastodon first failed because the token lacked `write:media`; Operator made a new
    token with it and reconnected, and `retry_failed` sent it at 22:26 UTC. The README,
    the Connections page and the token error message now name `write:media`.
  - `upload_media` first got 403 from Wikimedia: a Worker's fetch sends no User-Agent,
    and Wikimedia refuses such requests. It now sends
    `Postarella/0.0.0 (+https://github.com/KIFFCollective/Postarella)` (version
    9eef8489). The R1 checks are unchanged.
- 2026-12-07: R2 (`docs/research/r2-next-networks.md`) accepted by the Operator. New
  milestone order: M5 Discord, M6 Threads, M7 Meta (Facebook Page and Instagram), M8
  YouTube (was M5), M9 open source readiness (was M6). `0.1.0` is tagged at the end
  of M9. Steam stays parked: it has no API for posting announcements or events.
  - Discord uses a channel webhook URL only (no bot, no bot token), so posts in an
    announcement channel are not crossposted to following servers. Images are capped
    at 8 MiB each, because Discord needs every image in one request and that keeps
    memory low and the request under 25 MiB.
  - Meta supports both Facebook Login for Business (a long-lived Page token, which
    also posts to the Instagram account linked to the Page) and Instagram Login (for
    an Instagram account without a Page; a 60-day token refreshed by the cron job).
  - Instagram refuses non-JPEG images at schedule time. No conversion; that stays in
    v2.
  - Threads: if the X API refuses replies to your own post (X restricts programmatic
    replies since 2026-02-23), X is dropped from threads and multi-part posts to X are
    refused at schedule time.
  - Not decided yet, defaults: YouTube community posts wait for the API's general
    availability (planned for 2027); the largest YouTube video size is set when M8 is
    planned.
- 2026-12-07: M5 (Discord).
  - The webhook URL is parsed into its id and token, and every request goes to
    `https://discord.com/api/v10`, whatever host was pasted (discord.com,
    discordapp.com, canary or ptb). A pasted URL can never send the token elsewhere,
    and no safe-fetch check is needed. The id, token and server id are stored
    encrypted together; the label is the webhook's name.
  - The webhook is checked with a free `GET` when connecting, not on a schedule:
    Postarella has no periodic health checks for any network. A 401, 403 or 404 on
    a post marks the connection broken ("you should not attempt to use it again",
    Discord's Rate Limits page).
  - Text and alt text are counted by JavaScript string length (UTF-16 code units).
    Discord's docs do not say how it counts; this count is never lower than a count
    of code points or graphemes, so Postarella never lets through text Discord
    refuses. It can refuse text with many emoji that Discord would accept.
  - Files are named `image-N.<ext>` from the sniffed type, because Discord shows an
    attachment inline only when its name has an image extension.
  - Discord has no idempotency key, so a request the network layer repeats could post
    twice. Postarella still never retries.
  - Discord's developer docs moved from discord.com/developers/docs to
    docs.discord.com/developers (301 redirects, seen 2026-12-07).

## 2026-12-08

- 2026-12-08: M5 definition of done met on production (version 78ea224c). One post with
  an image and alt text reached Discord only, as the Operator asked:
  a Discord test post (link omitted). The Operator checked that the image and alt text show correctly.
  - It reused the M4 image. A fresh `upload_media` of a Commons file got "it answered
    400" from Wikimedia, not from Postarella: upload.wikimedia.org answers 400 to
    thumbnail URLs at widths it does not pre-render (640, 800 and 1024 px gave 400;
    960 and 1280 px gave 200, checked 2026-12-08). The original file URL and
    `commons.wikimedia.org/wiki/Special:FilePath/<name>` both work. No code change.
- 2026-12-08: M6 (threads).
  - Part 1 of a thread stays in `posts` (body, media_ids); parts 2 and up go in a new
    `post_parts` table. Existing posts needed no data migration. Each delivery has a
    `part` (default 1), so a thread has one delivery per network per part, all with
    the post's scheduled time.
  - `schedule_post` keeps `text`, `media_ids` and `text_overrides` for part 1 and adds
    `replies: [{ text, text_overrides?, media_ids? }]`, rather than a new `parts`
    list, so existing callers keep working. At most 10 parts. Every part is checked
    on every network before anything is written; errors name the part.
  - A network's part k+1 is due only when every earlier part on that network is
    `sent` (a subquery in `findDueDeliveries`). `dispatchDelivery` checks again and
    skips without claiming if the parent is not sent. A run does not send a reply in
    the same run as its parent; it goes on the next run, about a minute later. That
    keeps the request budget loop unchanged.
  - Bluesky replies need the root's and parent's URI and CID, so `deliveries` gains
    `remote_cid`. Posts sent before M6 have no CID and cannot be replied to; that does
    not matter, since threads are created whole.
  - Failure, retry and cancel: a failed part holds the later parts on that network
    (shown as "waiting for part k"); other networks carry on. `retry_failed` takes
    an optional `part`, and only failed rows are ever reset, so nothing sent is sent
    again. `cancel_post` already cancels every pending row, later parts included.
  - Discord webhooks cannot reply, so a Discord thread is consecutive messages in
    the channel, in order.
  - Compose offers text-only replies; images and per-network text for replies are
    available through `schedule_post`.
  - X was to be refused for threads at schedule time (`canReply: false` on the
    adapter) until one real self-reply showed X accepts it. The test passed, so the
    refusal was reverted before it was deployed (see 2026-12-07 below).
  - Deployed 2026-12-08, version b7956004 (X threads still allowed there, for the
    self-reply test); migration `20261208014853_wakeful_the_executioner` applied after
    Void saved a D1 restore point (bookmark
    `0000002f-00000013-0000513b-d1d6de84519d0391efb5e28da8193c54`).
- 2026-12-07: M6 real tests on production (version b7956004, approved by the Operator).
  - X accepts replies to your own posts through the API, despite the 23 February 2026
    changelog limit on programmatic replies. A test thread of two posts worked: part 2
    replied to part 1. Cost about $0.03 for the two posts. So X keeps `canReply: true` and stays in threads; the refusal
    commit was reverted before it was deployed.
  - Definition of done: one thread to Bluesky,
    Mastodon, Discord and X, part 2 with the link. All parts arrived in order, and
    Mastodon part 2 arrived after the retry. X cost about $0.215 for
    this thread, so a self-reply with a URL is billed at the URL price ($0.20), not the
    $0.01 summoned price: moving the link into a reply does not save money on X.
  - Retry: the Mastodon part 2 delivery was set to `failed` by hand in D1 (one row).
    The other parts still sent. `retry_failed` (network mastodon, part 2) sent only that
    reply, in reply to Mastodon part 1.
  - Deployed 2026-12-07 (2026-12-08 02:10 UTC), version fa081363, with X kept in
    threads. No migration.

## 2026-12-09

- 2026-12-09: M9 documentation was written before M7 (Meta) and M8 (YouTube) exist, so
  the README describes only the four networks that work and calls the others planned.
- 2026-12-09: Self-hosters deploy with `void secret put` and `void deploy`, after
  deleting the committed `void.lock.json`, which names the maintainer's account and
  database. The file stays committed because the maintainer's deploys need it.
- 2026-12-09: SPDX headers are on this project's own `.ts`, `.svelte` and `.mjs`
  files. Generated migrations and the template-owned `scripts/secrets.mjs` are left
  alone (an update would overwrite the header).
- 2026-12-09: `BETTER_AUTH_SECRET` was added to `env/.env.schema` so that
  `vp preview` runs locally while `pnpm run dev` is broken (docs/ISSUES.md).
- 2026-12-09: `void.lock.json` is no longer committed (Operator decision), replacing the
  entry above and the "commit it" advice in Void's docs and TECH_STACK. It describes one
  deployment, and a public repository should not carry the maintainer's. CI does not need
  it (check and build pass without it). Whoever deploys keeps their own copy.

## 2026-12-10

- 2026-12-10: Version policy: caret ranges plus the lockfile; exact pins only for holds
  recorded here. hono left Void's range (`>=4.13.19 <4.13.24`) for `^4.13.19`
  (`server/user-count.ts` imports its `Context` type). `.npmrc` was already removed on
  2026-12-02.
- 2026-12-10: Void and @void/svelte 1.13.1 -> 1.14.0, fixing the vp dev bug ("Worker var
  CREDENTIALS_KEY conflicts with a Cloudflare binding", docs/ISSUES.md). Void 1.14.0
  declares `better-auth: ^1.7.30`, so better-auth and its plugins (@better-auth/mcp,
  @better-auth/oauth-provider) moved 1.7.29 -> 1.7.30 to stay on one version. Checked:
  `vp check`, `vp test` (195 tests), `vp build`, and the dev server start.

## 2026-12-11

- 2026-12-11: The maintainer's deployment is served at `https://postarella.kiff.website`,
  a Cloudflare Custom Domain listed in `void.config.ts` (`cloudflare.routes`). workers.dev
  stays on, so clients and callbacks registered on the old address keep working. No app
  URL variable is needed: the auth base URL, trusted origin, MCP resource and X callback
  all follow the request's host. Sessions and MCP tokens belong to the host that issued
  them. The route makes the file specific to one deployment, so the README tells other
  deployers to change it.
- 2026-12-11: `preview_urls` is off. The first deploy of Void 1.14.0 stopped because the
  new version's preview URL answered 500 on every path, while the same version answered
  200 on the workers.dev address through a version override (`docs/ISSUES.md`). With
  previews off, `void deploy` checks readiness the second way, before moving traffic. It
  needs `CLOUDFLARE_WORKERS_SUBDOMAIN` in the shell. Nothing used the preview URLs.
- 2026-12-11 (accepted after a trial): the KIFF UI kit is a git dependency pinned to
  one commit of KIFFCollective/kiff-ui (`&path:/packages/ui`), because it is not on npm.
  This is an exact pin, held until the kit publishes releases. `@lucide/svelte` is added
  for the sidebar icons. The commit is the merge of kiff-ui PR 8. No Vite settings or CSS workarounds are needed. Findings:
  docs/research/kiff-ui-trial.md.

## 2026-12-12

- 2026-12-12: D1 read replication stays unset in `void.config.ts`. Void's docs say new
  databases start with it off and that omitting the option keeps the current setting, so
  SPEC (opt-in) and the config already agree. Setting `false` would override a choice a
  deployer made in their own account. Sending is safe either way, because the dispatcher
  reads through a primary-first session. Only the dispatcher does: pages and MCP tools use
  Void's request-scoped `db`, so on a database that has replicas a new request can show
  slightly old data for a moment. This departs from TECH_STACK's advice to set `false`
  (docs/STACK_NOTES.md).
- 2026-12-12: A refused per-network text is reported by `OverrideTextError`, keyed
  `text_overrides.<network>`, so Compose shows each message at its own box. These are
  checked before the other text and image checks, so all of them in the first part are
  reported together and none is lost to a later problem. Other problems, including those
  in replies (which have no per-network boxes in Compose), stay by the Schedule button.
- 2026-12-12 (Operator approved the dependency): `tlds` supplies the list of top-level
  domains, so X counting and the cost warning treat a bare domain such as `example.com`
  as a link, following twitter-text 3.1.0's rules. X's full library was not used: it is
  much larger and its domain list is old. Link finding moved to `shared/links.ts`, so the
  Compose page and the server use the same rule. Mastodon and Bluesky still link only
  http and https addresses.
- 2026-12-12: File names whose ending is a country domain, such as `main.py`, `run.sh` or
  `README.md`, count as links for X. twitter-text 2.0.5 and 3.1.0 link them; only the old
  1.14.x skipped a bare name on a country domain (except `.co` and `.tv`) with no path.
  The aim is to count as X does, and an extra warning is safer than a missed charge.

## 2026-12-16

- 2026-12-16: Fallow (3.58.0, run with `npx`, not a dependency) gates CI as a ratchet using
  committed baselines in `fallow-baselines/`: dead code, duplication and complexity fail
  only when new. Fallow has no Void plugin, so the Void entry points are listed in
  `.fallowrc.json`. `export` was dropped from symbols used only in their own file. See
  `docs/FALLOW.md`.

## 2026-12-17

- 2026-12-17: The root route `/` is the public landing page (`client/Landing.svelte`) for
  anyone not signed in, and the Board (`client/Board.svelte`) for the signed-in owner. It
  replaces the old redirect to `/sign-in`, which stays at `/sign-in` and is linked from the
  landing page header. The landing page ships in every deploy, so a self-hoster sees it too.
  It has no analytics and makes no external requests. Its only scripts come from the UI kit: the
  shared layout sets the theme before first paint, and the theme toggle switches it. The custom domain
  `postarella.kiff.website` was already set in `void.config.ts` (2026-12-11), so no route
  change was needed. Trade-off: the page makes no comparison with other tools, because the
  repo has no research that backs one.
- 2026-12-17: The dashboard page `/cellar` is now `/images`, with no redirect, because 0.1.0 is
  unreleased and no one has the old address saved. The nav label "Cellar" stays, since
  cheese names are allowed in dashboard copy. Code comments and variables lost cheese names.
- 2026-12-17: `docs/TECH_STACK.md` stays in `docs/`. Pancakes manages it and AGENTS.md,
  `env.ts`, `scripts/secrets.mjs` and the skills point at it. `docs/README.md` maps the docs
  and `docs/research/README.md` indexes the research reports.
- 2026-12-17: New tests cover the MCP tools, the cron dispatch route, the internal-request
  guard and the owner-only sign-in. Owner-only sign-in is tested on the `auth.ts`
  configuration with a mocked `defineAuth`, not through a real Better Auth sign-up.
- 2026-12-17: No smoke script runs in CI. `smoke-bluesky.ts` posts for real. `smoke-mcp-oauth.ts`
  needs no outside secrets but needs a running dev server, and the first Vite run can fail
  while it bundles dependencies, so a CI job would be flaky.
- 2026-12-17: The dashboard says "Images" everywhere (nav, page title, header, links). The
  cheese words "Cellar", "Wheel" and "Slice it to" left the dashboard, and `slice` became
  `delivery` in the UI and code. The SPEC and older decision entries keep the old words
  because they record history. The landing page reads the version from `package.json`, so it
  cannot go stale. The `.agents/skills` and `.claude/skills` copies stay duplicated, because
  pancakes writes both and `claude` needs real files in `.claude/skills`.
- 2026-12-17: `@kiffcollective/ui` is pinned to the kiff-ui tag `v0.0.0` instead of a commit
  hash. The tag is annotated and points at the commit that was pinned before
  (42c724f), so the lockfile still resolves to the same code. kiff-ui had no tags and its
  package version is 0.0.0, so the tag follows `v<package version>`. A tag can be moved by
  someone with push access, so the lockfile commit hash is what makes installs repeatable.
  The next step is publishing the kit to npm and using a caret range.

## 2026-12-29

- 2026-12-29: `void.lock.json` is committed again and `cloudflare.account_id` is pinned
  (Operator decision), replacing the 2026-12-09 entry. A new machine or CI can then deploy
  with environment variables only. The file holds identifiers, not credentials. Self-hosters
  delete it and set their own account.
- 2026-12-29: Deploy scripts pass `--platform cloudflare`. `void secret` has no such flag and
  reads `.void/project.json`, which Git ignores, so `scripts/select-platform.mjs` writes that
  file when it is missing. It is separate from `scripts/secrets.mjs` because template updates
  overwrite that one.
- 2026-12-29: A push to main deploys through `.github/workflows/deploy.yml`, which calls
  `ci.yml` first, so `ci.yml` no longer has its own push trigger. A separate job checks for
  the secrets so the deploy job can be skipped. With required reviewers on the `production`
  environment, each of the two jobs asks for approval. A deploy that changes
  `void.lock.json` fails the run after deploying, because CI cannot commit it.
