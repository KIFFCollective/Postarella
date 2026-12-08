# Postarella

> One post, every slice.

A tiny, self-hosted cross-posting router for your own Cloudflare account. An AI client
(like Claude) posts through an MCP server, and a small dashboard handles setup and shows
the queue. Free software under AGPL-3.0-or-later.

**Status:** early, but it posts. Bluesky, Discord, Mastodon and X work (X is optional),
with images and alt text. YouTube comes later. Claude schedules posts through the MCP tools; the
dashboard has a Board, Compose, Connections and a page per post.

## Run it locally

Needs Node.js 24.22+ or 26.12+ (an LTS release; Void refuses Node 25) and pnpm
(`npm install -g pnpm@latest`).

```sh
pnpm install
pnpm run env        # writes .env from env/.env.schema (local values only)
pnpm run dev        # http://localhost:5173 (local D1 database, migrations applied)
pnpm run check      # format, lint, type checks and unit tests (Vite+)
```

Open http://localhost:5173 and create the owner account. The first account is the
owner, and sign-up closes after that.

To try the whole Claude-style OAuth flow against a running server, sign up locally
with `POSTARELLA_EMAIL` and `POSTARELLA_PASSWORD` from `.env` once, then:

```sh
pnpm run smoke:mcp http://localhost:5173
```

Against a deployed copy, pass your own owner credentials instead:
`POSTARELLA_EMAIL=you@example.com POSTARELLA_PASSWORD=... pnpm run smoke:mcp https://<your-url>`.

## Deploy

```sh
pnpm exec void connect --platform cloudflare   # opens your browser to sign in to Cloudflare
pnpm exec void deploy                          # builds, creates D1, applies migrations, deploys
```

Right after the first deploy, open your deployed URL and create the owner account.
Until you do, anyone who finds the URL could claim it. Then add `<your URL>/mcp` to
Claude as a custom connector.

## Connecting networks

Open **Connections** in the dashboard. Claude never sees any network credentials.

- **Bluesky:** your handle and an app password (Settings, Privacy and security, App
  passwords).
- **Mastodon:** your instance address and an access token from Preferences,
  Development, New application, with the scopes `read:accounts`, `write:statuses` and
  `write:media`. Without `write:media`, posts with images fail on Mastodon.
- **Discord:** a channel webhook URL (Edit Channel, Integrations, Webhooks, New
  Webhook, Copy Webhook URL). Anyone with the URL can post to that channel, so treat
  it like a password. Images up to 8 MB each.
- **X:** optional, and it costs money. See below.

### Setting up X

X is the only network that charges per post, so a deploy works without it.

1. Sign in at [console.x.com](https://console.x.com) and buy some API credits (X has no
   free allowance; a few dollars covers hundreds of plain posts).
2. Create an app of type **Web App** (a confidential client).
3. Add the callback URL `https://<your-url>/api/auth/callback/twitter`. The Connections
   page shows the exact address for your deploy. For local development X requires
   `http://127.0.0.1:5173/api/auth/callback/twitter` (not `localhost`), so open the
   dashboard at `http://127.0.0.1:5173` when connecting X locally.
4. Give the app's Client ID and Client Secret to the server as `X_CLIENT_ID` and
   `X_CLIENT_SECRET`, then deploy again. With Infisical, put them in
   `prod:/postarella` and run `pnpm run deploy`. Without Infisical, use
   `pnpm exec void secret put X_CLIENT_ID=<id>` and
   `pnpm exec void secret put X_CLIENT_SECRET=<secret>`, then deploy.
5. On the Connections page, click **Connect X** and approve on X. Postarella asks for
   `tweet.read tweet.write users.read media.write offline.access`.

The **Check** button refreshes the X token, which is free. It confirms that X still
accepts the connection.

## What it costs

- **Cloudflare:** the Workers free plan is enough for personal use.
- **Bluesky, Discord and Mastodon:** free.
- **X (pay per use, prices from docs.x.com on 2026-12-03):** about **$0.015 per post**,
  and about **$0.20 per post that contains a link**, roughly 13 times more. Compose
  warns you before you schedule an X post with a link, and `schedule_post` returns the
  same warning to Claude. Link-heavy posting on X gets expensive quickly. Connecting X
  costs about $0.01 (one profile lookup). X can change its prices; the console shows the
  current ones.

## Where to start

- `docs/SPEC.md`: the stable contract (goals, stack, architecture, data model).
- `docs/roadmap/v1.md`: first release, split into session-sized milestones.
- `docs/roadmap/v2.md`: outbox with Cloudflare Queues, image optimization, extras.
- `docs/DECISIONS.md`: why things are the way they are.
- `docs/TODO.md`: open work, flagged for the maintainer (Operator) or a coding agent.
- `AGENTS.md`: the working agreement for AI coding sessions.

Starting a session: open the repo in Claude Code and say
"Get started on M0" (it will read `AGENTS.md`, `docs/SPEC.md`, and the v1 roadmap first).

## License

AGPL-3.0-or-later. Personal deployments are unaffected. If you run a modified version as
a public service, you must publish your changes. The full license text is in
`LICENSE.md`.
