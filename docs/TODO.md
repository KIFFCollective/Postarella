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
      `POSTARELLA_EMAIL=... POSTARELLA_PASSWORD=... pnpm run smoke:mcp https://<your-url>` (no `--`: pnpm passes it through).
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

- [ ] **[Operator]** `server/owner.ts`: the owner-only rule counts users, then inserts. Two
      sign-ups in the same instant on a brand new deploy could both pass. Accepted because
      the window closes once the owner signs up.
- [ ] **[Operator]** `auth.ts`: open Dynamic Client Registration (anyone can register an
      OAuth client; nobody gets a token without owner consent).
- [ ] **[Operator]** `docs/DECISIONS.md`: one entry per non-obvious M0 choice.

---

## M1: open items

- [ ] **[Operator]** Review and merge the `m1` branch. It is already deployed.
- [ ] **[Operator]** Optional: click through the Board and Connections pages in a browser.
      They were checked over HTTP and with the dev server, not by hand.
- [ ] **[Agent]** Bluesky accounts on a self-hosted PDS: sign-in goes to `bsky.social`,
      which only knows Bluesky-hosted accounts. Add a "server" field if anyone needs it.
- [ ] **[Agent]** D1 read replication: SPEC section 9 says it is on by default; Void 1.12.2
      docs say it is opt-in and new databases start with it off. Databases created by
      Void 0.21.3+ before that change may have replicas. The dispatcher uses a
      primary-first session, so it is safe either way; the Board may show a few seconds of
      lag if replicas are on. Decide whether to set `database: { readReplication: false }`.

---

## M2: open items

- [x] **[Operator]** Review the `m2` branch. Reviewed 2026-12-04.
- [x] **[Operator]** Merge `m2` into `main`. Merged 2026-12-03.
- [x] **[Operator]** Click through Compose and the Board in a browser. Done 2026-12-04:
      a post composed in the dashboard went to Bluesky and Mastodon with per-network
      text, both sent on the first run.
- [ ] **[Agent]** If an instance changes its character limit, the stored limit is stale
      until the owner reconnects. Refresh it on a schedule if this ever bites.
- [ ] **[Agent]** Compose shows schedule errors under the text box only; per-network
      override errors could point at their own box.

---

## M3: open items

- [x] **[Operator]** Create the X app and give Postarella its credentials (README,
      "Setting up X"): a console.x.com **Web App** with callback
      `https://postarella.richard-fox-241.workers.dev/api/auth/callback/twitter`, some
      API credits, and the Client ID and Secret in Infisical `prod:/postarella/X_CLIENT_ID`
      and `prod:/postarella/X_CLIENT_SECRET`. Then an agent runs `pnpm run deploy` and you
      click **Connect X** on the Connections page.
- [x] **[Agent]** After that: M3 definition of done (one scheduled text post reaches X;
      Compose shows the cost warning for a post with a link). Costs about $0.03.
- [ ] **[Operator]** Review and merge the `m3` branch. It is deployed; X stays "not set
      up" until the credentials exist.
- [ ] **[Operator]** Decide whether to offer `server/auth/refresh-lock.ts` upstream on
      better-auth#11561. Operator writes and posts any report; agents never post
      upstream. Tracked on Ringmaster's upstream issues list.
- [ ] **[Operator]** Decide whether to request a supported way to use auth (for example
      `getAuth`) from scheduled handlers and queues in Void. Operator writes and files
      any request; agents never post upstream. Tracked on Ringmaster's upstream issues
      list.
- [ ] **[Agent]** Known gap in refreshLock: linking X again while a refresh runs may
      spend the new grant's refresh token (noted on better-auth#11561). Rare with one owner.
- [ ] **[Agent]** X counting treats bare domains ("example.com") as plain text; X counts
      them as 23-character links and bills the post as "with URL". The Compose cost
      warning misses them too. Handle bare domains if this ever matters.
- [ ] **[Agent]** X Premium accounts may post longer text; Postarella always applies 280.

---

## Decisions wanted before M1: Operator attention

- [x] **[Operator]** Shared rate limiting. Done 2026-11-02: `auth.ts` sets
      `rateLimit: { storage: 'database' }`, with migration `20261102053642_melted_namora`
      (the `rateLimit` table). Redeployed by the maintainer on 2026-12-01.
- [x] **[Operator]** CI. Approved 2026-12-01. `.github/workflows/ci.yml` runs
      `pnpm run check`, `pnpm test` and `pnpm run build` on every push and pull request.
- [x] Upstream Void issues: void#661 filed and fixed (`getAuth(c)`); the Vitest issue
      was fixed upstream by void#762 before it was filed. See `docs/ISSUES.md`.
- [x] **[Operator]** Node.js upgraded 2026-12-01 to 26.14.0 LTS (nvm-windows); the old
      system Node was removed on 2026-12-02.
- [x] **[Operator]** Redeploy after the Void 1.12.2 upgrade (`npx void deploy`). Done
      2026-12-02: Claude called `list_connections` (returned `{"connections":[]}`),
      unauthenticated `POST /mcp` returns 401, and the protected resource metadata
      returns 200.
- [ ] **[Operator]** SPEC section 17 open decisions still unanswered (2 and 3 decided
      2026-12-01):
  - 1: confirm the name (GitHub, npm, and domain checks are M6).
  - 5: hosted demo? (Default: no.)

---

## Known follow-ups, not yet scheduled

- [ ] **[Agent]** Re-enable `.svelte` type checking when `svelte-check` supports
      TypeScript 7.
- [ ] **[Agent]** The Void-managed block in `AGENTS.md` still says
      `injected-by-void-v1.2.1`; `void prepare` on 1.12.2 did not update it either.
      Leave it to Void.
- [x] **[Operator]** R1 decided 2026-12-07: CIMD with an in-code origin allowlist and
      DCR fallback; layered `upload_media` checks (20 MB, JPEG/PNG/GIF/WebP, 15 s); no
      separate library. See `docs/research/r1-safe-fetch.md` and DECISIONS.
- [ ] **[Agent]** SPDX license headers in source files (scheduled for M6).
- [ ] **[Agent]** M6 README: self-hosters have no Infisical, so `pnpm run deploy`
      (which pushes from Infisical first) fails for them. Document `void secret put
      CREDENTIALS_KEY` plus `void deploy` as their path. After the next
      `pancakes update`, push skips itself when Infisical credentials are absent
      (TECH_STACK 8.8, "Deploying without Infisical").
- [ ] **[Operator]** Decide on `BETTER_AUTH_SECRET`: it has no backup, and Worker secrets
      cannot be read back. Either live with that, or replace it once with a value made
      by `pnpm run secrets gen BETTER_AUTH_SECRET` (signs you out; clear the `jwks`
      table; MCP clients authorise again). TECH_STACK 8.8, "Better Auth's secret".

---

## M4: open items

- [x] **[Operator]** Mastodon tokens need the `write:media` scope for images. A token made
      for M2 with only `read:accounts` and `write:statuses` is refused on upload (the
      delivery fails with a message saying so and the connection is flagged). Make a
      new token with `write:media` added and reconnect; reconnecting also stores the
      instance's media limits. Done 2026-12-07: new token, Mastodon reconnected.
- [ ] **[Operator]** Review and merge the M4 pull request. It is already deployed.
- [ ] **[Agent]** The Cellar and Compose image pieces were checked by build and HTTP
      only: `pnpm run dev` fails on main too with "Worker var CREDENTIALS_KEY conflicts
      with a Cloudflare binding of the same name" (Void 1.13.1, see ISSUES.md).
      Click through them in a browser once dev works again.

---

## M5: open items

- [x] **[Operator]** Create a webhook in a Discord channel and paste its URL on the
      Connections page.
- [x] **[Agent]** Definition of done: one post with an image and alt text reaches
      Discord, and `get_post` shows the Discord message link. Done 2026-12-08:
      https://discord.com/channels/843913843863584798/1080601874471854190/1579674712009875486
- [ ] **[Operator]** Review and merge the M5 pull request.

## M6: open items

- [x] **[Agent]** X self-reply test (approved 2026-12-08): an X-only two-part thread
      without links. Record whether X accepts it and the cost. If it does, set
      `canReply: true` for X in `server/adapters/index.ts` and deploy; if not,
      record that X is dropped from threads and deploy the refusal. Done 2026-12-07:
      X accepted it (post `01a2535d-6081-738b-874f-f12789b6ab59`, about $0.03);
      `canReply` stays `true`.
- [x] **[Agent]** Definition of done (approved 2026-12-08): a two-part thread, part 2
      with the link, to Bluesky, Mastodon and Discord; Mastodon part 2 forced to fail
      in D1 and retried alone. Done 2026-12-07 with X included (post
      `01a25360-dff8-7239-877a-f17131ee82fa`); see DECISIONS.
- [ ] **[Operator]** Optional: click through Compose (Add a reply) and the post page
      for a thread in a browser. They were built and type-checked, not clicked.
- [ ] **[Operator]** Review and merge the M6 pull request.

## M7: before the build

- [ ] **[Operator]** Prepare Meta by hand with `docs/guides/meta-setup.md`: Page,
      professional Instagram account, Business-type app with Facebook Login for
      Business and Instagram, App Roles, the five values in Infisical
      `prod:/postarella`, and the signed-out visibility test (step 7).
