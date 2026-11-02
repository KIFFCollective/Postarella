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
      key to reach the Better Auth instance. It could break on a Void upgrade.
- [ ] **[Operator]** `server/owner.ts`: the owner-only rule counts users, then inserts. Two
      sign-ups in the same instant on a brand new deploy could both pass. Accepted because
      the window closes once the owner signs up.
- [ ] **[Operator]** `auth.ts`: open Dynamic Client Registration (anyone can register an
      OAuth client; nobody gets a token without owner consent).
- [ ] **[Operator]** `docs/DECISIONS.md`: one entry per non-obvious M0 choice.

---

## Decisions wanted before M1: Operator attention

- [ ] **[Operator]** Shared rate limiting. Each Worker instance keeps its own count of
      sign-in attempts and client registrations today. SPEC 7.1 asked to consider
      `rateLimit: { storage: 'database' }` in M0 if cheap. Cost: one line, one migration,
      and a D1 write per auth request (free tier: 100,000 writes per day). Recommendation:
      turn it on. Then **[Agent]** implements it.
- [ ] **[Operator]** CI. The repo is now on GitHub. A small GitHub Actions workflow could run
      `npm run check` and `npm test` on every push. Recommendation: add it. Then
      **[Agent]** writes it.
- [ ] **[Operator]** File upstream Void issues (no existing issue found on 2026-10-23).
      **[Agent]** can draft them:
  - A public way to get the Better Auth instance from a route, so `__voidAuth` is not
    needed.
  - Vitest fails when `voidPlugin()` is loaded (it starts a second dev server).
- [ ] **[Operator]** SPEC section 17 open decisions still unanswered:
  - 1: confirm the name (GitHub, npm, and domain checks are M6).
  - 2: make X optional at deploy time?
  - 3: encrypt stored OAuth tokens with `account.encryptOAuthTokens` from M3?
    Recommendation: yes.
  - 5: hosted demo? (Default: no.)

---

## Known follow-ups, not yet scheduled

- [ ] **[Agent]** Temporal check in the Workers runtime (deferred from M0 to M1, where dates
      are first used). Worker `compatibility_date` is the scaffold's 2026-02-24.
- [ ] **[Agent]** UUID v7: ask the Operator whether to use the `uuid` package or a small
      tested function (M1).
- [ ] **[Agent]** Re-enable `.svelte` type checking when `svelte-check` supports
      TypeScript 7.
- [ ] **[Agent]** Watch void#661 (public accessor for the Better Auth instance). When
      Void ships one, replace the `__voidAuth` read in `server/void-auth.ts` with it.
- [ ] **[Agent]** `npm audit` reports 18 findings, all in transitive dependencies
      (undici, esbuild, minimatch, deepmerge and others). Review before M1 ships
      anything that faces the internet beyond M0.
- [ ] **[Agent]** The Void-managed block in `AGENTS.md` still says
      `injected-by-void-v1.2.1`; `void prepare` on 1.4.0 did not update it. Leave it to
      Void.
- [ ] **[Agent]** Research item R1 (safe outbound fetch and CIMD) before M4. See
      `docs/roadmap/v1.md`.
- [ ] **[Agent]** SPDX license headers in source files (scheduled for M6).
