# Postarella

> One post, every slice.

A tiny, self-hosted cross-posting router for your own Cloudflare account. An AI client
(like Claude) posts through an MCP server, and a small dashboard handles setup and shows
the queue. Free software under AGPL-3.0-or-later.

**Status:** early. The Cheese Knife (M0) is in progress: owner sign-in, an OAuth-protected
MCP endpoint, and one tool (`list_connections`, which has no networks to list yet).
Nothing posts anywhere yet.

Networks planned, in order: Bluesky, Mastodon, X, YouTube.

## Run it locally

Needs Node.js 24.22+ or 26.12+ (an LTS release; Void refuses Node 25) and pnpm
(`npm install -g pnpm@latest`).

```sh
pnpm install
pnpm run env        # writes .env from env/.env.schema (local values only)
pnpm run dev        # http://localhost:5173 (local D1 database, migrations applied)
pnpm run check      # format, lint, and type checks (Vite+)
pnpm test           # unit tests
```

Open http://localhost:5173 and create the owner account. The first account is the
owner, and sign-up closes after that.

To try the whole Claude-style OAuth flow against a running server, sign up locally
with `POSTARELLA_EMAIL` and `POSTARELLA_PASSWORD` from `.env` once, then:

```sh
pnpm run smoke:mcp -- http://localhost:5173
```

Against a deployed copy, pass your own owner credentials instead:
`POSTARELLA_EMAIL=you@example.com POSTARELLA_PASSWORD=... pnpm run smoke:mcp -- https://<your-url>`.

## Deploy

```sh
pnpm exec void connect --platform cloudflare   # opens your browser to sign in to Cloudflare
pnpm exec void deploy                          # builds, creates D1, applies migrations, deploys
```

Right after the first deploy, open your deployed URL and create the owner account.
Until you do, anyone who finds the URL could claim it. Then add `<your URL>/mcp` to
Claude as a custom connector.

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
