# Decisions

One short entry per non-obvious choice. Newest at the bottom.

- 2026-10-23: Project name is Postarella (working title). M0 is called the Cheese Knife.
- 2026-10-23: Semantic Versioning. First release is `0.1.0` (end of M6). Dependencies
  pinned to exact versions, upgraded deliberately with an entry here. Package manager: npm.
- 2026-10-23: MCP auth uses Better Auth's `mcp()` plugin with `jwt()`, not
  `oauthProvider()`. Spec v0.2 called `mcp()` deprecated; Better Auth 1.7 docs
  (better-auth.com/docs/plugins/mcp) recommend it for MCP servers. CIMD first, DCR only
  as an opt-in fallback, because the MCP 2026-07-28 revision deprecates DCR and Claude
  supports CIMD.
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
