# Postarella

> One post, every slice.

A tiny, self-hosted cross-posting router for your own Cloudflare account. An AI client
(like Claude) posts through an MCP server, and a small dashboard handles setup and shows
the queue. Free software under AGPL-3.0-or-later.

**Status:** planning. Nothing is built yet. The first milestone is the Cheese Knife (M0),
a foundation spike that proves the stack works.

Networks planned, in order: Bluesky, Mastodon, X, YouTube.

## Where to start

- `SPEC.md`: the stable contract (goals, stack, architecture, data model).
- `docs/roadmap/v1.md`: first release, split into session-sized milestones.
- `docs/roadmap/v2.md`: outbox with Cloudflare Queues, image optimization, extras.
- `CLAUDE.md`: the working agreement for AI coding sessions.

Starting a session: open the repo in Claude Code and say
"Get started on M0" (it will read `CLAUDE.md`, `SPEC.md`, and the v1 roadmap first).

## License

AGPL-3.0-or-later. Personal deployments are unaffected. If you run a modified version as
a public service, you must publish your changes. The full license text lands with the
open source readiness milestone (M6) unless a `LICENSE` file is already present.
