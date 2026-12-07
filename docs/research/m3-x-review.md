# M3 review: the X provider

Written 2026-12-03, before any M3 code, as SPEC section 11 asks. Sources were read on
that date: docs.x.com pages (listed at the end), and the installed source of Better Auth
1.7.29 and Void 1.12.2.

## Summary

X can be built for M3, but not quite as SPEC section 7.3 describes. Better Auth's X
provider is fine for the sign-in flow. Using Better Auth to store and refresh X
tokens for posting does not work well here, for three reasons:

1. **The dispatcher cannot reach Better Auth.** `getAccessToken` is called through
   `getAuth(c)`, which needs a request. Void builds the Better Auth instance per
   request and does not export a way to build one elsewhere. The cron job that posts
   has no request, so it cannot get an X token through Better Auth.
2. **X refresh tokens are single-use, and Better Auth's refresh has no lock.** X's
   docs: "Refresh tokens are single-use. Each refresh returns a new refresh token, and
   the one you sent stops working." and "If two workers refresh the same token at
   once, one of them fails." Better Auth refreshes inside `getValidAccessToken` with no
   claim or lock. If the dispatcher and a dashboard health check both refresh at the
   same moment, one of them uses a dead token and the stored token can end up wrong.
   The owner then has to reconnect X.
3. **Better Auth hides why a refresh failed.** Every refresh error becomes
   `FAILED_TO_GET_ACCESS_TOKEN`. Postarella could not tell "X revoked access,
   reconnect" from "X was briefly unreachable".

SPEC 7.3 already flags this: "Better Auth is built for sign-in. Using it as a token
vault for outbound posting is a stretch ... Revisit if it fights us." It does.

**Recommendation (needs your approval, it changes SPEC 7.3 and touches decision 3):**
write a small OAuth 2.0 PKCE flow for X in Postarella itself, and store the tokens in
the `connections` table, encrypted with `CREDENTIALS_KEY` like Bluesky and Mastodon.
Refresh happens in one service function. Before refreshing, that function claims the
connection row with a conditional UPDATE, the same pattern the deliveries already use.
It saves the new refresh token before using the new access token, as X's docs ask.
This is about 150 lines, with no new dependency.

## Findings

### Better Auth's X provider (`@better-auth/core` 1.7.29, `social-providers/twitter.mjs`)

- Endpoints: authorize `https://x.com/i/oauth2/authorize`, token
  `https://api.x.com/2/oauth2/token`, client authentication is HTTP Basic. All of these
  match X's docs.
- PKCE: yes, through Better Auth's shared `createAuthorizationURL`.
- Scopes are configurable (SPEC VERIFY item: confirmed). `scope: [...]` adds scopes,
  and `disableDefaultScope: true` removes the defaults. The defaults are `users.read
  tweet.read offline.access users.email`. Postarella does not need `users.email`.
- On connect, `getUserInfo` calls `GET /2/users/me` **twice** (once for the profile,
  once for the email). Under pay-per-use, user reads cost $0.010 each.
- Linking X to the owner's email account needs
  `account.accountLinking.allowDifferentEmails: true`, because X rarely shares an email
  that matches the owner's.
- `account.encryptOAuthTokens` encrypts tokens with `BETTER_AUTH_SECRET` (it uses
  `symmetricEncrypt`). That does work. Note that `BETTER_AUTH_SECRET` has no backup
  (see TODO).

### Void

- `auth.providers: ['twitter']` in `void.config.ts` **throws** when
  `AUTH_TWITTER_CLIENT_ID` or `AUTH_TWITTER_CLIENT_SECRET` is missing. That would break
  decision 2 (X is optional at deploy time). Any approach must configure X only when its
  credentials are present.

### X OAuth 2.0 (docs.x.com)

- Access token: 2 hours. Refresh token: "about 6 months, single-use". It is issued only
  with the `offline.access` scope.
- Authorization codes last 30 seconds.
- The rotation and concurrency quotes above come from X's OAuth 1.0a migration guide,
  which is the only page that states them. They are treated as true for all OAuth 2.0
  user tokens, because the page does not separate the cases and assuming otherwise is
  the riskier choice.
- Callback URLs must match exactly, and an app can have at most 10. Use `https://` in
  production. For local development X requires `http://127.0.0.1`, not `localhost`.
- App type: **Web App** (confidential client, which gets a client secret).
- OAuth 1.0a is disabled for new apps and retires on 2027-01-31. Not relevant here.
- Scopes Postarella needs: `tweet.read tweet.write users.read offline.access`, plus
  `media.write` for M4. Asking for `media.write` now avoids a reconnect later and costs
  nothing.

### Pricing (docs.x.com/x-api/getting-started/pricing)

- Pay-per-use, no subscription. Credits are bought up front in the Developer Console
  (`console.x.com`).
- Post create: **$0.015**. Post create **with a URL: $0.200** (about 13 times more).
  These match SPEC section 11.
- User read: $0.010 per resource. Charges for the same resource within one UTC day are
  deduplicated ("a soft guarantee").
- No free monthly allowance. There is a one-time $20 credit after the first purchase
  with a saved card, which expires after 3 months.
- An empty or negative balance blocks requests: HTTP 402 with type
  `.../credits-depleted` and a `billing_url`. An optional spending limit also blocks
  requests once reached.
- Token refresh: neither the pricing page nor the rate-limit page mentions it. It is
  treated as free, so the health check (a refresh) spends nothing. X says prices can
  change and that the Console shows the current rates.

### Rate limits (docs.x.com/x-api/fundamentals/rate-limits)

- `POST /2/tweets`: 100 per 15 minutes per user, and 10,000 per 24 hours per app. The
  dispatcher's 5 deliveries a minute stays below both.
- `GET /2/users/me`: 75 per 15 minutes per user.
- On a 429, X sends `retry-after` and `x-rate-limit-reset`. The docs show two different
  429 bodies. Postarella will read only the status code and headers, never the body
  text (SPEC section 12).

### Posting (docs.x.com/x-api/posts/create-post)

- `POST https://api.x.com/2/tweets` with `{"text": "..."}` returns 201 with
  `data.id`. A missing scope gives 403 with type `.../missing-scopes`.
- No idempotency key. As with Bluesky, a send that times out ends as "may or may not
  have been published" through the existing stuck sweep.
- The official docs do not mention a duplicate-content error. If X answers 403 for
  another reason, the slice fails with the status and error type only.
- Post URL: `https://x.com/i/web/status/{id}` works without knowing the handle.

### Counting characters (docs.x.com/fundamentals/counting-characters)

- The limit is 280 weighted characters (more with X Premium). Text is normalised to
  NFC first.
- Weights come from twitter-text `config/v3.json`. Code points U+0000–U+10FF,
  U+2000–U+200D, U+2010–U+201F and U+2032–U+2037 count as 1. Everything else counts
  as 2. Every emoji counts as 2, however many code points it has. Every URL counts as 23.
- X recommends the `twitter-text` library. Its last release is 3.1.0 from 2020-03-31.
  It has no TypeScript types and pulls in `core-js`, `twemoji-parser` and `punycode`.
- **Recommendation:** no new dependency. Write a short counter from the v3 rules,
  reusing `findLinks` and `Intl.Segmenter`, and test it against the examples in X's
  docs. If it is ever wrong, X refuses the post and the slice fails clearly. Premium
  limits are not supported in v1, so 280 always applies.

## Recommended M3 design (if approved)

- **Configuration:** `X_CLIENT_ID` and `X_CLIENT_SECRET`, declared as optional in
  `env.ts`. Production values live in Infisical. Without them, the Connections page
  shows the X card as "not set up", with the setup steps, and scheduling to X is
  refused. A deploy works without them (decision 2).
- **Connect:** `/connections` has a "Connect X" button. A route starts PKCE: it saves
  the state and code verifier in a short-lived row and redirects to X. The callback
  route checks the owner session and the state, then exchanges the code. It calls
  `GET /2/users/me` once, for the handle (about $0.01 per connect), and stores the
  tokens encrypted in `connections`. Better Auth is not involved.
- **Refresh:** `getXAccessToken(database, key)` returns the stored token if it is valid
  for more than 2 more minutes. Otherwise it claims the row (`refreshing_at`, as a
  conditional UPDATE) and refreshes. It saves the new refresh token before returning
  the new access token. If X answers `invalid_grant`, it marks the connection
  unhealthy ("Reconnect X"). If another worker holds the claim, the delivery is left
  for the next run.
- **Health:** the badge shows the stored state. A "Check" button refreshes the token,
  which costs nothing.
- **Adapter:** `POST /2/tweets`, text only.
  - 201 sends the delivery, with the URL `x.com/i/web/status/{id}`.
  - 401 marks the credentials as rejected.
  - 402 fails the delivery with "X credits are used up. Add credits at console.x.com."
  - 429 fails the delivery with the reset time.
  - Any other status keeps only the status and the problem `type`.
- **Cost warning:**
  - Compose shows "This X post contains a link and costs about $0.20 instead of
    $0.015" before scheduling.
  - `schedule_post` adds a `warnings` array to its result, so Claude can tell you too.
  - The README gets a cost section.
- **`account.encryptOAuthTokens`:** turned on as decided, even though X no longer uses
  the account table. It protects any future linked provider (YouTube in M5) from the
  start.
- **Tests:** weighted counting, PKCE URL building, the refresh claim (two refreshes at
  once, and only one calls X), the error mapping, and "X not configured".

## What you would need to do

1. Create an X developer account at `console.x.com` and buy credits (a few dollars
   covers hundreds of plain posts).
2. Create an app of type **Web App**. Add these callback URLs:
   `https://postarella.richard-fox-241.workers.dev/api/auth/callback/twitter` and
   `http://127.0.0.1:5173/api/auth/callback/twitter`.
3. Send me the Client ID and Client Secret (I store them in Infisical, never in chat
   logs or the repo). Then click "Connect X" on the Connections page.

## Follow-up research: what others found (2026-12-03)

The maintainer asked whether a separate flow would drift away from Better Auth, and
what others have run into.

- **Better Auth issue #11561** ("Concurrent getAccessToken / refreshToken calls refresh
  the same provider token twice"), opened 2026-10-03, is still **open**, with no linked
  fix. It names X as an affected provider. A second user confirmed it on 1.7.1 with
  `encryptOAuthTokens: true` (one refresh returned 200, the two concurrent ones 400).
  The reporter's workaround needs four parts: a lease per account with a generation
  counter, a 30-second skew, a wrapped `refreshAccessToken`, and a database trigger.
  They note that "a lease in front of `auth.api.refreshToken` is not enough on its own"
  and that it "reaches into the provider object and the stored row".
- **Better Auth issue #11557**: a rotated refresh token was lost when the account write
  failed after the refresh. This is fixed in 1.7.7, and Postarella is on 1.7.29.
- **Better Auth issues #7703, #5801 and #7999**: `getAccessToken` problems in stateless
  mode. These do not affect Postarella, which uses a database.
- **elizaOS issue #29954** (their X plugin) had the same race: several loops refreshed
  X's single-use token at once and the loser got `invalid_grant`. They fixed it by
  making refresh run one at a time in their own code.
- **Better Auth docs (concepts/oauth):** a background job must pick the account by
  `accountId`. The docs do not cover calling Better Auth from a job that has no
  request.
- **Void:** no issue or doc covers using `getAuth` from a scheduled job. Void builds the
  instance per request and does not export a factory.
- **OAuth libraries:** `arctic` 3.7.0 (MIT, fetch-only, works on Workers, has an X
  provider with PKCE and refresh) and `oauth4webapi` 3.8.9 (MIT, no dependencies) are
  both maintained. Either could handle the protocol steps if hand-written OAuth code is
  a concern.

### Approaches compared

|                                 | A. Better Auth as SPEC says                                                                                          | B. Own flow, no library                          | C. Own storage, `arctic` for the protocol |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------- |
| Connect (PKCE, state, callback) | Better Auth                                                                                                          | Postarella                                       | arctic + Postarella routes                |
| Refresh from the cron job       | Not possible directly. Needs a self-call through an internal HTTP route, or a second hand-built Better Auth instance | Postarella                                       | arctic + Postarella                       |
| Single-use token race           | Open upstream (#11561). Needs the reporter's workaround, which wraps Better Auth internals                           | A lease on the `connections` row                 | Same as B                                 |
| Why a refresh failed            | Hidden (`FAILED_TO_GET_ACCESS_TOKEN`)                                                                                | Visible                                          | Visible                                   |
| New dependency                  | No                                                                                                                   | No                                               | Yes (`arctic`)                            |
| Drift from Better Auth          | Most: patches around its internals that can break on any upgrade                                                     | None at its edges: Better Auth is not used for X | Same as B                                 |
| Fits Bluesky and Mastodon       | No                                                                                                                   | Yes (`connections`, `CREDENTIALS_KEY`)           | Yes                                       |

On drift: B and C do not fork or patch Better Auth. They leave it doing what it is
built for, which is the owner's sign-in and the MCP OAuth server, and keep X beside it,
like Bluesky and Mastodon. Option A is the one that drifts, because making it safe
means wrapping parts of Better Auth that are not public API. YouTube (M5) will meet
the same cron problem. Google's refresh tokens are reusable, so the race does not
apply there, but the "no request in the cron job" problem does. Whatever is picked here
sets the pattern for M5.

If Better Auth later fixes #11561 and Void offers auth outside a request, moving X back
to Better Auth is a contained change: one connect route and one token function.

## Second follow-up: keeping X inside Better Auth (2026-12-03)

The maintainer asked for a cohesive workaround, such as a Better Auth plugin, and noted
that `arctic` is deprecated. npm confirms it: `pnpm view arctic deprecated` returns
"Package no longer supported." It is dropped, and option C goes with it.

### What the source and docs show

1. **Plugin hooks cover server-side calls.** Better Auth 1.7.29 sends every
   `auth.api.*` call through the same `hooks.before` / `hooks.after` pipeline as HTTP
   requests (`api/to-auth-endpoints.mjs`, `api/dispatch.mjs`: "a router or `auth.api.*`
   call runs it through the configured hook pipeline"). After-hooks also run when the
   endpoint throws an `APIError`, and `getAccessToken` turns every refresh failure into
   one. A plugin can therefore take a lock before `/get-access-token` and
   `/refresh-token` and release it afterwards. It uses only public plugin features:
   `hooks`, a `schema` field on `account`, and `ctx.context.adapter`.
2. **Upstream suggests the same shape.** Issue #11561 asks for "a pluggable lock around
   the refresh (`account.refreshLock?: (accountId, fn) => Promise<T>`)". No such option
   or plugin exists yet; searches found none. The WorkOS write-up on this race also
   recommends a lock, or a conditional write, keyed on the user and provider.
3. **The refresh step itself can be replaced through a public option.** Each social
   provider accepts a `refreshAccessToken(refreshToken)` option. Postarella can pass its
   own version for X, about 20 lines calling X's token endpoint. When X answers with an
   error, it records why (revoked, or unreachable) before Better Auth hides the reason.
4. **The cron job can reach Better Auth through Void's in-process `fetch`.** Void's
   `fetch` from `void/client` calls `app.fetch(request, env, ctx)` inside the Worker,
   with no network hop (`dist/index.mjs`, `compileWorkerClient`;
   `runtime/client/fetch-server.mjs`). Outside a request it falls back to the origin
   `http://worker.local`. A request made this way goes through Void's normal middleware,
   so `getAuth(c)` works in the route it calls. Void's docs list only "server-side
   rendering and route handlers" as uses, so calling it from a cron job is
   **undocumented** and must be proven in dev first.
5. **Void's issue list has nothing on this.** Searches for cron, scheduled,
   `getAuth`, `linkSocial`, `getAccessToken` and social providers found no related
   issue (only #717, a fixed cron bundling bug).

### Option D: Better Auth for X, plus a small lock plugin

- **Provider:** `socialProviders.twitter` in `auth.ts`, added only when `X_CLIENT_ID`
  and `X_CLIENT_SECRET` are set (keeps X optional). Settings:
  - `disableDefaultScope` with the four scopes we need, plus `media.write`
  - `disableImplicitSignUp`
  - a `getUserInfo` that makes one `/2/users/me` call instead of two
  - `account.accountLinking.allowDifferentEmails`
  - `account.encryptOAuthTokens`
- **Connect:** the owner clicks "Connect X", which calls Better Auth's `linkSocial`.
  No Postarella OAuth code.
- **Lock plugin** (`server/auth/refresh-lock.ts`, about 60 lines):
  - adds a `refreshLockedUntil` field to `account`
  - a before-hook on `/get-access-token` and `/refresh-token` claims it with one
    conditional update, and only when the token is within 30 seconds of expiry
  - if someone else holds the lock, the call fails with "refresh in progress" and the
    delivery is retried on the next run
  - an after-hook releases the lock; the lock also expires on its own after 30 seconds
- **Refresh reason:** a Postarella `refreshAccessToken` for X. When X refuses the
  refresh token, it marks X "Reconnect X". Network errors leave X healthy.
- **Cron:** the cron job calls `fetch("/internal/dispatch")` in-process. That route
  checks a random token made once per Worker isolate and held only in memory. Outside
  callers cannot know it, and in-process calls share it. The route then runs the
  existing dispatcher, which now has `getAuth(c)` for X tokens.
- **Gaps that remain:**
  - Issue #11561's re-link case: if the owner reconnects X during a refresh, the
    refresh can spend the new token. With one owner this is unlikely. If it happens,
    the fix is to reconnect again.
  - The in-process call from a cron job relies on undocumented Void behaviour. Suggest
    a Void feature request for auth access in scheduled handlers.

### Updated comparison

|                            | A. Better Auth as SPEC says    | B. Own flow        | D. Better Auth + lock plugin                 |
| -------------------------- | ------------------------------ | ------------------ | -------------------------------------------- |
| OAuth code we write        | None (does not work from cron) | About 150 lines    | About 20 lines (refresh only)                |
| Race                       | Open upstream                  | Lease on our row   | Lock plugin with public hooks                |
| Reaches cron               | No                             | Yes                | Yes, through undocumented in-process `fetch` |
| Refresh failure reason     | Hidden                         | Visible            | Visible (our `refreshAccessToken`)           |
| Uses Better Auth internals | Workaround would               | No                 | No                                           |
| Tokens stored              | `account` (encrypted)          | `connections`      | `account` (encrypted)                        |
| If upstream fixes #11561   | —                              | Optional move back | Delete the plugin                            |

Recommendation: **D**, if the in-process cron call works in dev. If it does not, B is
the fallback, and a Void feature request should be filed either way.

## Pages read

- https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code
- https://docs.x.com/fundamentals/authentication/oauth-2-0/overview
- https://docs.x.com/fundamentals/authentication/oauth-2-0/oauth-1-0a-token-exchange
- https://docs.x.com/fundamentals/security
- https://docs.x.com/fundamentals/counting-characters
- https://docs.x.com/fundamentals/developer-apps
- https://docs.x.com/x-api/getting-started/pricing
- https://docs.x.com/x-api/getting-started/free-credits
- https://docs.x.com/x-api/fundamentals/rate-limits
- https://docs.x.com/x-api/fundamentals/response-codes-and-errors
- https://docs.x.com/x-api/posts/create-post
- https://docs.x.com/changelog
- https://raw.githubusercontent.com/twitter/twitter-text/master/config/v3.json
- https://registry.npmjs.org/twitter-text
- Better Auth 1.7.29 source: `@better-auth/core/dist/social-providers/twitter.mjs`,
  `better-auth/dist/api/routes/account.mjs` (`getValidAccessToken`, `resolveUserId`),
  `better-auth/dist/oauth2/utils.mjs`, `better-auth/dist/oauth2/link-account.mjs`
- Void 1.12.2 source: `dist/auth-YtP6K4J3.mjs` (`getAuth`),
  `dist/better-auth-shared-BcqDt-37.mjs` (provider credentials)
- https://github.com/better-auth/better-auth/issues/11561
- https://github.com/better-auth/better-auth/issues/11557
- https://github.com/better-auth/better-auth/issues/8512
- https://github.com/elizaOS/eliza/issues/29954
- https://better-auth.com/docs/concepts/oauth
- npm registry entries for `arctic` and `oauth4webapi`
- https://workos.com/blog/oauth-refresh-token-race-condition
- Better Auth 1.7.29 source: `dist/api/to-auth-endpoints.mjs`, `dist/api/dispatch.mjs`
- Void 1.12.2 source: `dist/index.mjs` (`compileWorkerClient`),
  `dist/runtime/client/fetch-server.mjs`; docs `guide/jobs.md`, `guide/typed-fetch.md`,
  `reference/api/handlers.md`
- Void issues searched: cron, scheduled, getAuth, linkSocial, getAccessToken, fetch
