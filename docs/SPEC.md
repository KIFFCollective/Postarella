# Postarella

> One post, every slice.

A tiny, self-hosted cross-posting router. It runs on your own Cloudflare account, exposes
an MCP server so an AI client can post for you, and ships a small dashboard for setup
and for watching the queue. Free software (AGPL-3.0-or-later), built to cost close to
nothing to run.

Status: draft v0.3 (docs checked against Void and Better Auth 1.7 docs on 2026-10-23)
Audience: Claude Code (implementer) and the maintainer (reviewer, decision maker)

Files: this spec is the stable contract. Work is split into sessions:

- `docs/roadmap/v1.md`: milestones M0 to M9 (the first release)
- `docs/roadmap/v2.md`: outbox with Cloudflare Queues, image optimization, extras
- `AGENTS.md`: working agreement for every session
- `docs/DECISIONS.md`: running log of choices
- `LICENSE.md`: AGPL-3.0 license text
- `docs/REFERENCES.md`: docs and sources behind this spec
- `docs/TODO.md`: open work flagged [Operator] or [Agent]

Versioning: Postarella follows Semantic Versioning (https://semver.org). The first
release is `0.1.0` (M0 to M6 and M9; M7 Meta and M8 YouTube come after it). Until `1.0.0`, minor versions may break things.

## 1. Vocabulary (dashboard and docs only)

Cheese words are for humans. Code uses plain names.

| Word         | Meaning                                                 | Code name    |
| ------------ | ------------------------------------------------------- | ------------ |
| Wheel        | A post, before it is divided                            | `posts`      |
| Slice        | One post going to one network                           | `deliveries` |
| Board        | The queue and history view                              | `/` page     |
| Cellar       | The media library                                       | `media`      |
| Cheese Knife | The foundation milestone (M0): proves the stack can cut | M0           |

## 2. Goals

- One remote MCP server with a handful of posting tools.
- Networks in build order: Bluesky, Mastodon, X, YouTube.
- Scheduled posts with per-network delivery status and retry of only failed slices.
- A basic web dashboard with guided "connect this network" setup flows.
- Single tenant: one deploy equals one owner. No hosted multi-tenant version.
- Cheap: Cloudflare free tier if at all possible, plus whatever X charges per post.
- Easy for others to deploy to their own account (the point of open sourcing it).
- Readable code a hobbyist can follow end to end in an afternoon.

## 3. Non-goals (v1)

- Teams, roles, billing, or a hosted offering.
- Content generation. The AI client drafts, Postarella delivers.
- Reading timelines, analytics, DMs, likes, follows.
- Newsletter or email sending (Resend's MCP covers that) and CMS posting (already covered).
- Instagram, Facebook, LinkedIn, TikTok, Threads. The adapter interface must make them
  possible later. None are built now.

## 4. Engineering principles

1. Simple and readable beats clever and fast. Pick the version a newcomer understands.
2. Lego blocks: prefer what Void and Cloudflare already provide over custom code.
3. Boring dependencies. Ask the maintainer before adding any.
4. When simplicity and correctness conflict, flag the tradeoff. Do not silently choose.
5. No lock-free tricks. Concurrency control is plain database status transitions.
6. Frontend: Svelte through Void's pages. No React. No UI kits or client-side state
   libraries without asking. Server-rendered loaders and actions first.
7. One service layer. MCP tools and dashboard actions are both thin wrappers over
   `server/services/*`. Business logic lives nowhere else.
8. Never trust this spec's external API facts blindly. Anything marked VERIFY must be
   checked against current official docs before it is relied on.

## 5. Stack

| Concern         | Choice                                                                                                        | Notes                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App framework   | Void (native Void app, Cloudflare Workers target)                                                             | https://void.cloud/guide/ . New framework, stay on its latest release. VERIFY license compatibility with AGPL                                                                                  |
| Package manager | pnpm                                                                                                          | Same as every KIFF stack project (TECH_STACK section 5). Caret ranges, latest release that works (TECH_STACK section 3)                                                                        |
| Toolchain       | Vite+ (`vite-plus`, `vp` CLI): Vite, Vitest, Oxlint, Oxfmt                                                    | https://viteplus.dev/guide/ . Void's default build tool. `vp check` runs format, lint, and type checks. VERIFY Svelte support in Oxlint and Oxfmt                                              |
| Type checking   | TypeScript 7 via `vp check` (`.ts` only)                                                                      | `svelte-check` dropped for now: it does not support TypeScript 7. `.svelte` files are not type-checked yet; revisit later                                                                      |
| Validation      | `zod`                                                                                                         | Required by the MCP SDK; reuse it for env, forms, and tool inputs                                                                                                                              |
| IDs             | UUID v7 (time-sortable)                                                                                       | Workers only has `crypto.randomUUID()` (v4). Ask before choosing a package versus a small tested function                                                                                      |
| UI              | Svelte via Void pages routing (`@void/svelte`, `voidSvelte()` Vite plugin)                                    | Must be a native Void app, not SvelteKit: Void-managed auth is not supported in framework mode. Void docs show no Svelte page examples; VERIFY Svelte version and file names from the scaffold |
| Server routes   | Void `routes/` (Hono underneath)                                                                              | Handlers may return a raw `Response`. Dot folders are ignored except `.well-known`                                                                                                             |
| Database        | D1 + Drizzle via `void/db`                                                                                    | Migrations via `void db generate`, committed                                                                                                                                                   |
| Auth            | Better Auth, configured by Void (`auth.ts`, `defineAuth`)                                                     | Native Void apps only. Spread `defaults` explicitly (no deep merge). Plugin tables must appear in `void db generate` output. VERIFY: Void docs do not mention plugins                          |
| MCP transport   | Stateless route using the official MCP TypeScript SDK v2 (`@modelcontextprotocol/server`, `createMcpHandler`) | No Durable Objects, no `McpAgent` in v1                                                                                                                                                        |
| MCP auth        | Better Auth `mcp()` plugin (`@better-auth/mcp`) + `jwt()`, clients register via DCR                           | `mcp()` is itself the OAuth provider; do not also add `oauthProvider()`. Plugin versions must match the Better Auth version Void bundles (1.7.12 at M0). CIMD deferred to research item R1     |
| Files           | R2 via `void/storage`                                                                                         | Staged media                                                                                                                                                                                   |
| Scheduling      | Void `crons/`                                                                                                 | `export const cron = "..."` + `defineScheduled`                                                                                                                                                |
| Queues          | Void `queues/`                                                                                                | v2 only. Void configures no dead-letter queue                                                                                                                                                  |
| Images          | Cloudflare Images transformations                                                                             | v2 only                                                                                                                                                                                        |
| Secrets         | `env.ts` + Infisical + `scripts/secrets.mjs`                                                                  | `BETTER_AUTH_SECRET` is created by Void on deploy. The maintainer's deploy pushes values from Infisical first (`pnpm run deploy`, TECH_STACK 8.8)                                              |
| Deploy          | `void deploy` to the owner's Cloudflare account                                                               | `void.lock.json` is not committed (DECISIONS 2026-12-09)                                                                                                                                       |

## 6. Architecture

```mermaid
flowchart TB
    Claude["Claude (MCP client)"]
    Owner["Owner (browser)"]

    Claude -->|"Streamable HTTP + OAuth 2.1"| App
    Owner -->|"Svelte pages"| App

    subgraph App["Void app on Cloudflare Workers"]
        direction TB
        MCP["routes/mcp.ts<br/>MCP tools"]
        Pages["pages/* (Svelte)<br/>dashboard"]
        API["routes/api/*<br/>uploads"]
        WK["routes/.well-known/*<br/>OAuth metadata"]
        Crons["crons/dispatch.ts<br/>sends due slices"]
        Auth["auth.ts<br/>Better Auth"]

        Services["server/services/*"]
        Adapters["server/adapters"]

        MCP --> Services
        Pages --> Services
        API --> Services
        Crons --> Services

        Services --> Adapters

        Adapters --> Bluesky["bluesky"]
        Adapters --> Mastodon["mastodon"]
        Adapters --> X["x"]
        Adapters --> YouTube["youtube"]
    end

    App --> D1["D1<br/>posts, deliveries,<br/>media, connections,<br/>auth tables"]
    App --> R2["R2<br/>media waiting<br/>to be sent"]
    App --> Secrets["Worker secrets<br/>BETTER_AUTH_SECRET,<br/>CREDENTIALS_KEY,<br/>network app credentials"]
```

Repo layout (Void conventions win where they differ):

```
void.config.ts
env.ts                   typed env schema
auth.ts                  Better Auth customization (plugins, owner-only rules)
db/schema.ts             Drizzle schema (app tables; auth tables come from Void)
routes/
  mcp.ts                 the MCP endpoint
  .well-known/           only if Void does not forward Better Auth's discovery URLs
  api/                   upload, media serving, OAuth link callbacks if needed
pages/                   Svelte dashboard (file conventions per Void docs)
crons/dispatch.ts        v1 dispatcher
queues/                  v2
server/
  services/              posts, deliveries, connections, media (all business logic)
  adapters/              types.ts, bluesky.ts, mastodon.ts, x.ts, youtube.ts
  crypto.ts              AES-GCM for manually entered credentials
  limits.ts              per-network text and media rules
test/
docs/                    SPEC.md, DECISIONS.md, TODO.md, REFERENCES.md
docs/roadmap/            v1.md, v2.md
README.md  AGENTS.md  LICENSE.md
```

## 7. Auth and credentials

### 7.1 Who can do what

- Single owner. The first account created becomes the owner. After that, sign-up is
  closed. Claude Code must make this airtight and add a test.
- Mechanism (checked in Better Auth docs): a `databaseHooks.user.create.before` hook
  that throws `APIError` when any user already exists. A database hook covers every
  path that creates a user (email sign-up and social sign-in), unlike
  `emailAndPassword.disableSignUp`, which cannot allow the first owner through.
- Linked-provider flows (X, Google) must not be usable to create new users. The hook
  above covers this; also set `disableImplicitSignUp` on those providers.
- Auth endpoints keep Void's default rate limits (Better Auth default: 3 sign-in
  attempts per 10 seconds per client IP). Do not weaken them. Note: the default memory
  store counts per Worker instance. `rateLimit: { storage: 'database' }` shares the
  count; consider it in M0 if cheap.

### 7.2 MCP clients (Claude and others)

- Postarella acts as an OAuth 2.1 authorization server and as the protected resource,
  using Better Auth's `mcp()` plugin with `jwt()`. (Draft v0.2 said `mcp()` was
  deprecated; Better Auth 1.7 docs say the opposite. It is the recommended plugin for
  MCP servers and is not labelled beta.)
- Client identity, for now: Dynamic Client Registration (DCR), open to unauthenticated
  callers (`allowDynamicClientRegistration` and
  `allowUnauthenticatedClientRegistration`). Postarella makes no outbound fetch to
  register a client. Cost: anyone can add rows to the OAuth client table (rate limited);
  nobody gets a token without the owner signing in and approving consent.
- Client identity, later: Client ID Metadata Documents (CIMD, `@better-auth/cimd`).
  The MCP 2026-07-28 revision prefers CIMD and deprecates DCR. CIMD makes the server
  fetch a URL a client hands it, so it needs an SSRF-safe fetcher. Better Auth only
  ships a Node fetcher (DNS pinning via `node:dns`, `node:net`, `node:https`) whose
  guarantees do not hold on Workers. Research item R1 (roadmap, before M4) decides how
  to do this; it may become its own project.
- Discovery (checked in M0): Better Auth builds RFC 8414 authorization server metadata
  and RFC 9728 protected resource metadata itself, but Void only forwards `/api/auth/*`
  to it. `routes/.well-known/[...path].ts` passes the root discovery URLs through. The
  issuer is `<origin>/api/auth`, so the metadata lives at
  `/.well-known/oauth-authorization-server/api/auth`; the resource metadata is at
  `/.well-known/oauth-protected-resource/mcp`.
- `/mcp` is wrapped with `requireMcpAuth`, which returns `401` with a
  `WWW-Authenticate` pointer to the resource metadata. Claude needs that `401`.
- The consent screen is a Svelte page (`consentPage` option). Only the owner can
  approve, and only the owner can sign in, so this follows from 7.1.
- M0 is not done until a real Claude connection succeeds.
- Fallback if the OAuth path is blocked: a long random bearer token stored as
  a Worker secret, for clients that accept a static header (Claude Code does). Document
  it as the lesser option. Do not build it unless M0 shows the primary path is blocked.

### 7.3 Network credentials (the "setup flows")

Better Auth does not cover every network. Use it where it fits, and a plain encrypted
form where it does not.

| Network  | Connection method                                                                                                                                                                     | Stored where                     |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| X        | OAuth 2.0 with PKCE via Better Auth account linking. Scopes: `tweet.read tweet.write users.read media.write offline.access`. Access tokens last about 2 hours, so refresh is required | Better Auth `account` table      |
| YouTube  | Google provider via `linkSocial` with scope `youtube.upload`, `accessType: "offline"`, `prompt: "select_account consent"` so a refresh token is always issued                         | Better Auth `account` table      |
| Bluesky  | Form: handle + app password                                                                                                                                                           | `connections`, AES-GCM encrypted |
| Mastodon | Form: instance URL + access token                                                                                                                                                     | `connections`, AES-GCM encrypted |

Rules:

- Better Auth's built-in Twitter/X provider is used. Checked in M3: its scopes are
  configurable (`scope`, `disableDefaultScope`). Postarella turns off the defaults
  (which include `users.email`) and asks for exactly the scopes above.
- `account.encryptOAuthTokens` is on from M3 (open decision 3).
- Always read tokens through Better Auth's `getAccessToken` so refresh is handled once.
- X refresh tokens are single-use (about 6 months), and Better Auth does not stop two
  refreshes at once (better-auth#11561, open). Postarella's `refreshLock` plugin
  (`server/auth/refresh-lock.ts`) takes a lock in the account row around
  `/get-access-token` and `/refresh-token`. X's own `refreshAccessToken` option is
  Postarella's, so a refused refresh token is recorded as "reconnect X".
- Better Auth only exists inside a request (Void creates it per request). The cron job
  reaches it by calling an internal route in-process with Void's server `fetch`. See
  `docs/research/m3-x-review.md`.
- FLAG: Better Auth is built for sign-in. Using it as a token vault for outbound
  posting is a stretch. M3 kept it, with the two workarounds above (decided
  2026-12-03).
- Bluesky AT Protocol OAuth and Mastodon OAuth are not in v1. App password and pasted
  token are deliberately simple.
- Health checks must not spend money. For X, "healthy" means a token refresh works,
  not a paid API call.
- Claude never sees or handles network credentials.

## 8. Data model

Drizzle schema in `db/schema.ts`. Better Auth tables are generated by Void.

| Table         | Key columns                                                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `posts`       | id, body, media_ids (JSON), created_at                                                                                                                                                  |
| `deliveries`  | id, post_id, network, part (1 for the post itself), body_override, scheduled_at (UTC ISO), status, attempts, remote_id, remote_cid (Bluesky), remote_url, error, claimed_at, updated_at |
| `connections` | network (primary key), encrypted_credentials, label, status, updated_at (Bluesky and Mastodon only)                                                                                     |
| `post_parts`  | post_id, part (2 and up), body, media_ids (JSON): the replies of a thread                                                                                                               |
| `media`       | id, r2_key, mime, bytes, alt_text, created_at                                                                                                                                           |
| `settings`    | key, value (timezone, default networks)                                                                                                                                                 |

Indexes: `deliveries(status, scheduled_at)`.
All timestamps UTC. `schedule_post` rejects any time without an explicit offset, so a
naive time can never be silently misread as the wrong timezone.

## 9. Delivery state machine

```mermaid
stateDiagram-v2
    pending --> sending: claim
    sending --> sent: ok
    sending --> failed: error
    failed --> pending: retry_failed
    pending --> canceled: cancel
```

Rules:

- Claim with one conditional update:
  `UPDATE deliveries SET status='sending', claimed_at=? WHERE id=? AND status='pending'`.
  Proceed only if exactly one row changed. This stops double posting if runs overlap.
- No automatic retries in v1. After a timeout we cannot know whether the network got the
  post, and a duplicate public post is worse than a missed one.
- A row stuck in `sending` for more than 10 minutes becomes `failed` with a message that
  it may or may not have been published. It is never silently re-sent.
- D1 read replication is opt-in (new databases start with it off; checked against the
  Void 1.14.0 and Cloudflare D1 docs on 2026-12-12). `void.config.ts` does not set it, so
  a deploy keeps whatever the database has; databases deployed by Void 0.21.3, which
  turned it on, may still have it. Scheduler reads that decide what to send
  must use the primary (`withSession('first-primary')` per Void's D1 guide). Writes
  always go to the primary.
- FLAG FOR MAINTAINER: this favors never duplicating over convenience. v2 revisits
  retries with safe-error classes only.

## 10. Adapter interface

```ts
// server/adapters/types.ts
export interface PublishJob {
  text: string;
  idempotencyKey: string; // the delivery id; Mastodon uses it as Idempotency-Key
  media: PublishMedia[]; // in display order; empty for a text-only post
}
export interface PublishMedia {
  mime: string; // from the file's first bytes: image/jpeg, png, gif or webp
  altText: string; // empty when the owner gave none
  bytes: number;
  read(): Promise<Blob>; // reads the file from R2 only when the adapter needs it
}
export interface PublishResult {
  remoteId: string;
  url: string;
}

export interface Adapter {
  network: "bluesky" | "discord" | "mastodon" | "x" | "youtube";
  // Throws Error with a human-readable message. Never retries internally.
  publish(job: PublishJob, auth: unknown): Promise<PublishResult>;
}
```

Adapters upload images one at a time, so at most one file is in memory, except Discord,
which takes every image in one request (images capped at 8 MiB each). Every network
needs a sized body (a raw blob for Bluesky, multipart for Mastodon and X), which is
why media is a lazy `Blob` rather than a stream (DECISIONS 2026-12-07, M4).

`limits.ts` validates text and media rules per network before any slice row is created,
returns a clear error, and never truncates silently.

## 11. Network notes

Facts below are from research on 2026-10-22 and 23. VERIFY each against official docs.

**Bluesky**

- App password, create a session, create a record. VERIFY endpoints.
- Links and mentions need manually built "facets" (byte offsets in UTF-8) to be
  clickable. Text limit is by graphemes. VERIFY the number.
- Images are uploaded as blobs first, then referenced.

**Mastodon**

- Access token on the user's instance. Post via the statuses endpoint. VERIFY.
- Character limit is per instance. Read it from the instance. Never hardcode 500.
- Media is uploaded first, then attached. Alt text is supported.

**X**

- MAINTAINER NOTE: X is trickier than the other networks. Before M3 starts, review
  the X provider thoroughly: Better Auth's Twitter/X provider (scopes, PKCE, refresh,
  `media.write`), the generic OAuth fallback, X developer app setup, and current pricing
  and rate limits. Report findings before writing the adapter.
- Pay-per-use API. Reported: $0.015 per plain post, $0.20 per post containing a URL.
  VERIFY on docs.x.com. README must warn that link-heavy posts cost much more.
- No scheduling endpoint, so scheduling is entirely this app's job.
- Call the X API directly. Do not depend on XMCP: it publishes immediately and cannot
  schedule.
- Media needs the `media.write` scope. Rate limits (checked 2026-12-03): 100 post
  creations per 15 minutes per user, 10,000 per 24 hours per app.
- Text: 280 weighted characters (twitter-text v3 rules: most Latin counts 1, everything
  else 2, each emoji 2, each URL 23). Prices (checked 2026-12-03): $0.015 per post,
  $0.200 per post with a URL.

**Discord**

- A channel webhook URL pasted on the Connections page, stored encrypted; the whole URL
  is a secret. No bot and no bot token, so posts in an announcement channel are not
  crossposted (DECISIONS 2026-12-07).
- One `POST /webhooks/{id}/{token}?wait=true` per post: `content` up to 2000
  characters, up to 4 images in one multipart body with alt text in
  `attachments[].description` (1024 characters), `allowed_mentions` that parses
  nothing. Images up to 8 MiB each.
- Connecting checks the webhook with a free `GET`. A 401, 403 or 404 marks the
  connection broken; a 429 fails the delivery without a retry.
- The post link is `https://discord.com/channels/{guild_id}/{channel_id}/{message_id}`;
  the API docs do not document this format.

**YouTube** (highest risk, built last)

- Uploads from an unaudited API project created after 28 July 2020 are forced to private.
  The Google Cloud project must pass the YouTube API compliance audit. Document loudly.
- An OAuth app in Testing mode has refresh tokens that expire after 7 days. For personal
  use, publish the consent screen to Production and accept the unverified-app warning.
- Quota: about 1,600 units per upload against a default 10,000 per day (about 6 a day).
- Resumable upload: start a session, then PUT chunks in multiples of 256 KB. Use large
  chunks (for example 8 MB) so a 100 MB file stays under the free plan's 50 subrequests.
- Never pass video through a Worker request body (100 MB cap). Stage in R2, stream from R2.
- Default privacy is `private` unless the post explicitly asks otherwise.

## 12. MCP surface

| Tool               | Purpose                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_connections` | Which networks are connected and healthy                                                                                                                                    |
| `upload_media`     | Stage a file from a public URL into R2, return a media id                                                                                                                   |
| `schedule_post`    | Create a wheel and one slice per network. Args: text, networks, optional `scheduled_at` with offset (default: next dispatch), optional per-network text, optional media ids |
| `list_queue`       | Upcoming and recent slices with status                                                                                                                                      |
| `get_post`         | One wheel with per-network status, errors, URLs                                                                                                                             |
| `cancel_post`      | Cancel pending slices                                                                                                                                                       |
| `retry_failed`     | Move failed slices back to pending                                                                                                                                          |

Rules:

- No `publish_now` in v1. A near-future `schedule_post` leaves a window to cancel.
- Tool results never echo credentials or raw upstream error bodies.
- `upload_media` fetches arbitrary URLs. Require https, cap size, check content type,
  set a timeout, and refuse private address ranges. This is a real SSRF surface.
- The app never reads content back from networks in v1, which limits prompt injection
  exposure.

## 13. Dashboard (v1 scope)

Basic, server-rendered Svelte pages. No dashboard feature may exist that the service
layer does not also expose.

- First run: create the owner account, then sign-up closes.
- Board: upcoming and recent slices, status, cancel and retry buttons.
- Compose: text, network checkboxes, schedule time (in the owner's timezone), media.
- Post detail: per-network status, errors, links.
- Connections: one card per network with a guided setup flow and a status badge.
- Connect Claude: shows the MCP URL and how to add it as a connector.
- Cellar: uploaded media list.

## 14. Cost model (for the README)

- Cloudflare Workers free plan should be enough. Reported limits as of 2026-10:
  100,000 requests per day, 10 ms CPU per invocation (waiting on other APIs does not
  count), 50 external subrequests per request, 100 MB request body.
- D1, R2, KV have free tiers. VERIFY current numbers before publishing.
- X is the only per-post cost. Everything else is $0.
- Workers Paid only if a limit blocks a real use case.

## 15. Testing

- Unit tests: limits, Bluesky facets, state machine transitions, claim logic, crypto
  round trip, owner-only sign-up.
- Adapter tests mock `fetch`. No test calls a real network by default.
- One manual smoke script per adapter for a throwaway account, never run in CI.
- Use Void's local trigger endpoints to test cron and queues (`/__void/scheduled`,
  `/__void/queue`).

## 16. License and open source

- AGPL-3.0-or-later. `LICENSE.md` is in the repo. Add SPDX identifiers in source headers, and note in the
  README what AGPL means in plain words: personal deploys are unaffected, anyone running
  a modified public service must publish their changes.
- VERIFY every dependency's license is AGPL compatible (Void, `@void/svelte`, Better
  Auth and its `@better-auth/*` plugins, MCP SDK, zod).
- Never commit credentials. Scan git history before the first public push.
- Name: Postarella is a working title. Check GitHub, npm, and domain availability.

## 17. Open decisions for the maintainer

1. Confirm the name (one search found no collisions; that is not a clearance).
2. Decided 2026-12-01: X is optional at deploy time, so users can skip pay-per-use
   setup. A deploy without X credentials must work, with X simply not connectable.
3. Decided 2026-12-01: stored OAuth tokens are encrypted in v1, using Better Auth's
   built-in `account.encryptOAuthTokens`, from M3.
4. Decided 2026-10-23: Postarella uses Semantic Versioning, first release `0.1.0`.
   Revised 2026-12-02: dependencies use caret ranges with pnpm and stay on the latest
   release that works (TECH_STACK section 3). Upgrades still get a `docs/DECISIONS.md`
   entry.
5. Is a hosted demo worth the effort? (Default: no.)
