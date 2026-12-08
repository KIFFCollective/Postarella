// The adapters this version can post with. YouTube joins in a later milestone;
// until then it is refused when a post is scheduled.

import { publishToBluesky, type BlueskyCredentials } from "./bluesky.ts";
import { publishToDiscord, type DiscordCredentials } from "./discord.ts";
import { publishToMastodon, type MastodonCredentials } from "./mastodon.ts";
import type { Adapter, Network } from "./types.ts";
import { publishToX, type XCredentials } from "./x.ts";

const blueskyAdapter: Adapter = {
  network: "bluesky",
  canReply: true,
  publish: (job, credentials) => publishToBluesky(job, credentials as BlueskyCredentials),
};

const discordAdapter: Adapter = {
  network: "discord",
  canReply: true,
  publish: (job, credentials) => publishToDiscord(job, credentials as DiscordCredentials),
};

const mastodonAdapter: Adapter = {
  network: "mastodon",
  canReply: true,
  publish: (job, credentials) => publishToMastodon(job, credentials as MastodonCredentials),
};

const xAdapter: Adapter = {
  network: "x",
  // X limits programmatic replies since 2026-02-23 (X changelog), and whether a reply
  // to your own post is allowed is not documented. Threads stay refused for X until
  // one real self-reply proves it works (docs/roadmap/v1.md, M6).
  canReply: false,
  publish: (job, credentials) => publishToX(job, credentials as XCredentials),
};

const adapters: Partial<Record<Network, Adapter>> = {
  bluesky: blueskyAdapter,
  discord: discordAdapter,
  mastodon: mastodonAdapter,
  x: xAdapter,
};

/** The adapter for `network`, or null if this version cannot post there yet. */
export function adapterFor(network: Network): Adapter | null {
  return adapters[network] ?? null;
}
