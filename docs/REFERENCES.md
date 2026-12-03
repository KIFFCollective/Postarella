# References

Sources consulted while writing and correcting `docs/SPEC.md`. Check the official docs again
before relying on any fact here: these projects move fast.

Last reviewed: 2026-10-23.

## Void

- Guide (index): https://void.cloud/guide/
- Quickstart: https://void.cloud/guide/quickstart
- App types (native Void app vs meta framework): https://void.cloud/guide/app-types
- Authentication (Better Auth, `defineAuth`, rate limits): https://void.cloud/guide/auth
- Pages routing (Svelte via `@void/svelte`): https://void.cloud/guide/pages-routing/overview
- Server routing (`routes/`, `.well-known`, middleware): https://void.cloud/guide/server-routing

## Void issues that affect Postarella

Reviewed 2026-11-01 (first review 2026-10-23). See `docs/DECISIONS.md` for what we do about each.

- #565 (closed, fixed in Void 1.3.0) `better-auth/client/plugins` fails to resolve in dev (prefix alias): https://github.com/voidzero-dev/void/issues/565
- #550 (closed, fixed in Void 1.3.0) auth config regeneration in dev can reuse a cached config: https://github.com/voidzero-dev/void/issues/550
- PR #554 (merged, in Void 1.3.0) reload the auth config and its local imports in dev: https://github.com/voidzero-dev/void/pull/554
- PR #508 (merged) discover routes under `routes/.well-known`: https://github.com/voidzero-dev/void/pull/508
- #661 (open, filed by us) expose the per-request Better Auth instance to server routes: https://github.com/voidzero-dev/void/issues/661

## Better Auth (docs for v1.7)

- Docs index for LLMs: https://better-auth.com/llms.txt and https://better-auth.com/docs/llms.txt
- MCP plugin (`mcp()`, `requireMcpAuth`, CIMD): https://better-auth.com/docs/plugins/mcp
- OAuth provider plugin (DCR options, metadata, token verification): https://better-auth.com/docs/plugins/oauth-provider
- CIMD plugin: https://better-auth.com/docs/plugins/cimd
- JWT plugin: https://better-auth.com/docs/plugins/jwt
- Options reference (`disableSignUp`, `encryptOAuthTokens`, `rateLimit`): https://better-auth.com/docs/reference/options
- Hooks: https://better-auth.com/docs/concepts/hooks
- Database hooks (abort user creation): https://better-auth.com/docs/concepts/database
- Users and accounts (linking, token encryption): https://better-auth.com/docs/concepts/users-accounts
- OAuth concepts (`getAccessToken`, `linkSocial`): https://better-auth.com/docs/concepts/oauth
- Twitter/X provider: https://better-auth.com/docs/authentication/twitter
- Google provider: https://better-auth.com/docs/authentication/google
- Generic OAuth plugin: https://better-auth.com/docs/plugins/generic-oauth
- Rate limit: https://better-auth.com/docs/concepts/rate-limit

## Claude and MCP

- Claude connector authentication (CIMD, DCR): https://www.claude.com/docs/connectors/building/authentication
- Claude connector compatibility notes (third party): https://zuplo.com/learn/mcp/compatibility/clients/claude-connectors

## Bluesky (checked 2026-12-03 for M1)

- Lexicons (createSession, createRecord, app.bsky.feed.post, app.bsky.richtext.facet):
  https://github.com/bluesky-social/atproto/tree/main/lexicons and
  `packages/api/lexicons/app/bsky/` in the same repository
- Creating a post: https://docs.bsky.app/docs/tutorials/creating-a-post
- Rate limits (createSession 30 per 5 minutes and 300 per day per account):
  https://docs.bsky.app/docs/advanced-guides/rate-limits (source:
  github.com/bluesky-social/bsky-docs, `docs/advanced-guides/rate-limits.md`)
- XRPC error shape: https://atproto.com/specs/xrpc

## Toolchain

- Vite+ guide: https://viteplus.dev/guide/

## Cloudflare Workers

- Node.js compatibility: https://developers.cloudflare.com/workers/platform/nodejs-compatibility/

## Standards

- Semantic Versioning: https://semver.org
