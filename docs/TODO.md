# TODO

Open work that is not a roadmap checklist item. Each item names who needs to act.

- **[Operator]**: needs the maintainer (a decision, an account login, or a real-world check).
- **[Agent]**: Claude Code can do it in a session once it is approved or scheduled.

Move an item to `docs/DECISIONS.md` when it is decided, or delete it when it is done.

---

## M0 review: needs Operator attention

M0 code was finished and verified locally on 2026-10-23. The last two roadmap boxes
(deploy, real Claude connection) need the maintainer.

### Deploy and connect

- [x] **[Operator]** Sign in to Cloudflare: `npx void connect --platform cloudflare`.
- [x] **[Operator]** Deploy: `npx void deploy`. This creates D1, applies migrations, and
      deploys the Worker.
- [x] **[Operator]** Straight after the first deploy, open the deployed URL and create the
      owner account. Until then, anyone who finds the URL could claim it.
- [x] **[Operator]** Commit `void.lock.json` if the deploy generates it (Void docs say to).
- [ ] **[Operator]** Optional check of the deployed site:
      `POSTARELLA_EMAIL=... POSTARELLA_PASSWORD=... npm run smoke:mcp -- https://<your-url>`.
      Each run registers one extra OAuth client.
- [x] **[Operator]** Connect Claude to `https://<your-url>/mcp` over OAuth and call
      `list_connections`. Done 2026-11-01 from Claude Code; it returned
      `{"connections":[]}`. M0's definition of done is met.
- [ ] **[Operator]** Optional: also add the URL as a custom connector in the claude.ai
      app. Claude Code proved the OAuth flow; the claude.ai connector uses the same
      flow but has not been tried.

### Not tested yet

- The dashboard pages have only been checked over HTTP, not clicked through in a real
  browser. The in-page JavaScript that follows redirects after sign-in and consent first
  runs when Claude connects.
- Only the 2025 MCP protocol was tested locally. The 2026-07-28 protocol is first
  exercised by real Claude.

### Code to look at during review

- [ ] **[Operator]** `server/void-auth.ts`: reads Void's undocumented `__voidAuth` context
      key to reach the Better Auth instance. Goes away with the Void upgrade below.
- [ ] **[Operator]** `server/owner.ts`: the owner-only rule counts users, then inserts. Two
      sign-ups in the same instant on a brand new deploy could both pass. Accepted because
      the window closes once the owner signs up.
- [ ] **[Operator]** `auth.ts`: open Dynamic Client Registration (anyone can register an
      OAuth client; nobody gets a token without owner consent).
- [ ] **[Operator]** `docs/DECISIONS.md`: one entry per non-obvious M0 choice.

---

## Decisions wanted before M1: Operator attention

- [x] **[Operator]** Shared rate limiting. Done 2026-11-02: `auth.ts` sets
      `rateLimit: { storage: 'database' }`, with migration `20261102053642_melted_namora`
      (the `rateLimit` table). Redeployed by the maintainer on 2026-12-01.
- [x] **[Operator]** CI. Approved 2026-12-01. `.github/workflows/ci.yml` runs
      `npm run check` and `npm test` on every push and pull request.
- [ ] **[Operator]** Upstream Void issues:
  - Done: a public way to get the Better Auth instance, void#661 (fixed in Void 1.7.0).
  - Vitest fails when `voidPlugin()` is loaded. Drafted in `docs/ISSUES.md`. Probably
    fixed by void#762 in 1.8.0, so **[Agent]** re-tests after the Void upgrade before
    anyone files it.
- [ ] **[Operator]** Upgrade Node.js on this machine to 24.22+ (LTS) or 26.12+. Void
      1.12.2 refuses to install on Node 25.9 (`void prepare` exits). This blocks the
      Void upgrade below.
- [ ] **[Operator]** SPEC section 17 open decisions still unanswered (2 and 3 decided
      2026-12-01):
  - 1: confirm the name (GitHub, npm, and domain checks are M6).
  - 5: hosted demo? (Default: no.)

---

## Known follow-ups, not yet scheduled

- [ ] **[Agent]** UUID v7: install the `uuid` package (approved 2026-12-01) when M1 first
      needs IDs.
- [ ] **[Agent]** Re-enable `.svelte` type checking when `svelte-check` supports
      TypeScript 7.
- [ ] **[Agent]** Upgrade Void from 1.4.0 to 1.12.2 once Node is upgraded. Then replace
      the `__voidAuth` read in `server/void-auth.ts` with `getAuth(c)` from `void/auth`
      (added in 1.7.0 for void#661), drop the `isUnitTest` switch in `vite.config.ts` if
      void#762 fixed it, remove the `.void/tsconfig.json` placeholder step in
      `.github/workflows/ci.yml` (fresh clones fail `void prepare` on 1.4.0; fixed in
      1.6.1), and redeploy. Tried 2026-12-01: needs Better Auth ^1.7.27
      (latest 1.7.29), hono 4.13.19 (Void pins it), vite-plus 1.8.0 with
      `@voidzero-dev/vite-plus-core@8.3.8001`, and a regenerated `package-lock.json`
      (the old lock pins better-call 1.4.4 and vitest versions that conflict).
- [ ] **[Agent]** `npm audit` reports 18 findings, all in transitive dependencies
      (undici, esbuild, minimatch, deepmerge and others). Review before M1 ships
      anything that faces the internet beyond M0.
- [ ] **[Agent]** The Void-managed block in `AGENTS.md` still says
      `injected-by-void-v1.2.1`; `void prepare` on 1.4.0 did not update it. Leave it to
      Void.
- [ ] **[Agent]** Research item R1 (safe outbound fetch and CIMD) before M4. See
      `docs/roadmap/v1.md`.
- [ ] **[Agent]** SPDX license headers in source files (scheduled for M6).
