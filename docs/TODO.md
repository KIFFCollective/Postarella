# TODO

Open work that is not a roadmap checklist item. Each item names who needs to act.

- **[Operator]**: needs the maintainer (a decision, an account login, or a real-world check).
- **[Agent]**: Claude Code can do it in a session once it is approved or scheduled.

Move an item to `docs/DECISIONS.md` when it is decided, or delete it when it is done.

---

## First release

- [ ] **[Operator]** Work through "What the maintainer must do" in
      `docs/release-0.1.0.md`.
- [ ] **[Operator]** SPEC section 17 open decisions: 1 (confirm the name) and 5 (hosted
      demo? Default: no, and `0.1.0` does not include one).
- [ ] **[Operator]** Decide whether to add a copyright holder notice to `LICENSE.md`.
- [ ] **[Operator]** Run the fresh-account deploy, on the Workers Free plan first, and
      report whether sign-in hits the 10 ms CPU limit (`docs/release-0.1.0.md`, "Workers
      Free plan CPU limit").

## Checks on the deployed site

- [ ] **[Operator]** Optional: run
      `POSTARELLA_EMAIL=... POSTARELLA_PASSWORD=... pnpm run smoke:mcp https://<your-url>`.
      Each run registers one extra OAuth client.
- [ ] **[Operator]** Optional: add the URL as a custom connector in the claude.ai app
      (only Claude Code has been tried).
- [ ] **[Operator]** Optional: click through the dashboard in a browser, in particular the
      Images, Compose images and "Add a reply", and a thread's post page.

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

## R3: open decisions

From `docs/research/linkedin-and-coverage.md`, section 6. None is decided. Each has the
report's recommendation. Move each to `docs/DECISIONS.md` once decided.

- [ ] **[Operator]** 1. Blog announcements (link cards, then feed intake) before or after
      M7 and M8? Recommended: before.
- [ ] **[Operator]** 2. Trigger: feed plus poke, signed content webhook, or both?
      Recommended: feed plus poke only; a signed content webhook later only for a
      platform without a feed.
- [ ] **[Operator]** 3. RSS and Atom parsing: a small XML parser dependency, or a
      hand-written reader? Recommended: a small, widely used, dependency-free parser with
      a compatible license, checked at the start of the milestone; also read JSON Feed.
- [ ] **[Operator]** 4. Default mode for a new feed: hold (pending with a cancel window)
      or draft (waits for approval)? Recommended: draft for the first source, then hold
      with a 15-minute delay; build hold first.
- [ ] **[Operator]** 5. May the `{summary}` placeholder be shortened to fit a network's
      limit (bends SPEC's "never truncates silently")? Recommended: yes, for `{summary}`
      only, visible in the held or draft post; never the title, URL or hand-written text.
- [ ] **[Operator]** 6. LinkedIn API Terms: read section 3.1 item 26 ("automate
      posting"), item 20 (several apps for the same use) and section 2.2 (users' own
      credentials), and decide whether to accept the risk. Recommended: if still unsure,
      ask LinkedIn developer support. **LinkedIn work is blocked until this is decided.**
- [ ] **[Operator]** 7. LinkedIn: personal profile only, or company Page too?
      Recommended: personal first; Page only after a real Community Management API
      approval for a registered organization.
- [ ] **[Operator]** 8. LinkedIn tokens last 60 days with no refresh for most apps: is a
      reconnect every 60 days acceptable? Recommended: yes, with an expiry badge and a
      Board reminder 7 days before.
- [ ] **[Operator]** 9. Which new networks, in what order? Recommended: Telegram,
      Threads, LinkedIn personal; park Pinterest, Reddit and Google Business Profile; do
      not build TikTok, Medium or Substack.
- [ ] **[Operator]** 10. Instagram in blog announcements? Recommended: off by default
      for feed sources (an image is required and links are not clickable).
- [ ] **[Operator]** 11. Bluesky allows one embed per post: with images and a link, keep
      the images or the link card? Recommended: keep the images when the owner added
      some; otherwise the card.

## Known follow-ups, not yet scheduled

- [ ] **[Agent]** Bluesky accounts on a self-hosted PDS: sign-in goes to `bsky.social`,
      which only knows Bluesky-hosted accounts. Add a "server" field if anyone needs it.
- [ ] **[Agent]** If an instance changes its character limit, the stored limit is stale
      until the owner reconnects. Refresh it on a schedule if this ever bites.
- [ ] **[Agent]** Known gap in refreshLock: linking X again while a refresh runs may
      spend the new grant's refresh token (noted on better-auth#11561).
- [ ] **[Agent]** X Premium accounts may post longer text; Postarella always applies 280.
- [ ] **[Agent]** Re-enable `.svelte` type checking when `svelte-check` supports
      TypeScript 7.
- [ ] **[Agent]** The Void-managed block in `AGENTS.md` still says
      `injected-by-void-v1.2.1`. Leave it to Void.

- [ ] **[Agent]** KIFF UI kit: the pin is now the kiff-ui tag `v0.0.0` (the same commit as
      before). When the kit publishes to npm, move to a caret range on the npm package
      (docs/research/kiff-ui-trial.md).

## M7: before the build (not in 0.1.0)

- [ ] **[Operator]** Prepare Meta by hand with `docs/guides/meta-setup.md`: Page,
      professional Instagram account, Business-type app with Facebook Login for
      Business and Instagram, App Roles, the five values in Infisical
      `prod:/postarella`, and the signed-out visibility test (step 7).
