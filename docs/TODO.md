# TODO

Open work that is not a roadmap checklist item. Each item names who needs to act.

- **[Operator]**: needs the maintainer (a decision, an account login, or a real-world check).
- **[Agent]**: Claude Code can do it in a session once it is approved or scheduled.

Move an item to `docs/DECISIONS.md` when it is decided, or delete it when it is done.

---

## First release

- [ ] **[Operator]** Work through "Left for the Operator" in `docs/release-0.1.0.md`:
      what becomes public, the fresh-account deploy, the name and the release itself.
- [ ] **[Operator]** SPEC section 17 open decisions: 1 (confirm the name) and 5 (hosted
      demo? Default: no).
- [ ] **[Agent]** `pnpm run dev` does not start on Void 1.13.1 (`docs/ISSUES.md`). Try the
      current Void release; once it works, restore `pnpm run dev` in the README.

## Checks on the deployed site

- [ ] **[Operator]** Optional: run
      `POSTARELLA_EMAIL=... POSTARELLA_PASSWORD=... pnpm run smoke:mcp https://<your-url>`.
      Each run registers one extra OAuth client.
- [ ] **[Operator]** Optional: add the URL as a custom connector in the claude.ai app
      (only Claude Code has been tried).
- [ ] **[Operator]** Optional: click through the dashboard in a browser, in particular the
      Cellar, Compose images and "Add a reply", and a thread's post page.

## Custom domain

- [ ] **[Operator]** To use `https://postarella.kiff.website`: sign in there, and add
      `https://postarella.kiff.website/mcp` to MCP clients. Before linking X again from
      that address, add `https://postarella.kiff.website/api/auth/callback/twitter` to the
      X app's callback URLs. The old address keeps working.

## Decisions and review

- [ ] **[Operator]** M8: pick the largest YouTube video size (recommended 90 MB) and the
      consent screen type. See "Open questions" in `docs/guides/youtube-setup.md`.
- [ ] **[Operator]** `server/owner.ts`: the owner-only rule counts users, then inserts.
      Two sign-ups in the same instant on a brand new deploy could both pass. Accepted
      because the window closes once the owner signs up.
- [ ] **[Operator]** `auth.ts`: open Dynamic Client Registration (anyone can register an
      OAuth client; nobody gets a token without owner consent).
- [ ] **[Operator]** `BETTER_AUTH_SECRET` has no backup, and Worker secrets cannot be read
      back. Either live with that, or replace it once with a value made by
      `pnpm run secrets gen BETTER_AUTH_SECRET` (signs you out; clear the `jwks` table;
      MCP clients authorise again). TECH_STACK 8.8, "Better Auth's secret".
- [ ] **[Operator]** Decide whether to offer `server/auth/refresh-lock.ts` upstream on
      better-auth#11561. Operator writes and posts any report; agents never post
      upstream. Tracked on Ringmaster's upstream issues list.
- [ ] **[Operator]** Decide whether to request a supported way to use auth (for example
      `getAuth`) from scheduled handlers and queues in Void. Operator writes and files
      any request. Tracked on Ringmaster's upstream issues list.

## Known follow-ups, not yet scheduled

- [ ] **[Agent]** Bluesky accounts on a self-hosted PDS: sign-in goes to `bsky.social`,
      which only knows Bluesky-hosted accounts. Add a "server" field if anyone needs it.
- [ ] **[Agent]** D1 read replication: SPEC section 9 says it is on by default; Void 1.12.2
      docs say it is opt-in and new databases start with it off. The dispatcher uses a
      primary-first session, so it is safe either way. Decide whether to set
      `database: { readReplication: false }`.
- [ ] **[Agent]** If an instance changes its character limit, the stored limit is stale
      until the owner reconnects. Refresh it on a schedule if this ever bites.
- [ ] **[Agent]** Compose shows schedule errors under the text box only; per-network
      override errors could point at their own box.
- [ ] **[Agent]** Known gap in refreshLock: linking X again while a refresh runs may
      spend the new grant's refresh token (noted on better-auth#11561).
- [ ] **[Agent]** X counting treats bare domains ("example.com") as plain text; X counts
      them as 23-character links and bills the post as "with URL". The Compose cost
      warning misses them too.
- [ ] **[Agent]** X Premium accounts may post longer text; Postarella always applies 280.
- [ ] **[Agent]** Re-enable `.svelte` type checking when `svelte-check` supports
      TypeScript 7.
- [ ] **[Agent]** The Void-managed block in `AGENTS.md` still says
      `injected-by-void-v1.2.1`. Leave it to Void.

- [ ] **[Agent]** KIFF UI kit: move the commit pin to a released version once one exists,
      and restyle Cellar and Connections (docs/research/kiff-ui-trial.md).

## M7: before the build

- [ ] **[Operator]** Prepare Meta by hand with `docs/guides/meta-setup.md`: Page,
      professional Instagram account, Business-type app with Facebook Login for
      Business and Instagram, App Roles, the five values in Infisical
      `prod:/postarella`, and the signed-out visibility test (step 7).
