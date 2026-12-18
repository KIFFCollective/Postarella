# Changelog

Postarella uses [Semantic Versioning](https://semver.org). Before `1.0.0`, a minor version
may change behaviour or need a step from you; the notes will say so.

## 0.1.0 (not yet released)

The first release. Postarella runs on your own Cloudflare account, and an AI client such as
Claude posts through it.

### What it does

- Posts to **Bluesky**, **Mastodon**, **Discord** and **X**. X is optional and charges per
  post.
- Text, up to four images with alt text, scheduling and threads on all four.
- Seven MCP tools: `schedule_post`, `list_queue`, `get_post`, `cancel_post`,
  `retry_failed`, `upload_media` and `list_connections`, behind OAuth with your consent.
- A dashboard: the Board, Compose, the Cellar (images), Connections and a page per post.
- Checks each network's limits before a post is scheduled, and warns about X's price for
  posts with links.
- One owner per deployment. Stored network credentials are encrypted.

### Not in this release

- Facebook Page and Instagram.
- YouTube, and video on any network.
- A hosted demo. You run your own copy on your own Cloudflare account.
- Both Meta and YouTube are planned for later releases.

### Known limits

- Bluesky accounts on a self-hosted PDS cannot connect.
- X posts are held to 280 characters, also for Premium accounts.
- Images are never resized or converted.
- The Cloudflare Workers Free plan may be too small: signing in may exceed its 10 ms CPU
  limit. Nobody has tried a fresh Free account yet. Workers Paid costs $5 a month.

See "Deploy", "What it costs" and "Known limits" in the [README](README.md).
