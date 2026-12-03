// The adapters this version can post with. X and YouTube join in later
// milestones; until then they are refused when a post is scheduled.

import { publishToBluesky, type BlueskyCredentials } from "./bluesky.ts";
import { publishToMastodon, type MastodonCredentials } from "./mastodon.ts";
import type { Adapter, Network } from "./types.ts";

const blueskyAdapter: Adapter = {
  network: "bluesky",
  publish: (job, credentials) => publishToBluesky(job, credentials as BlueskyCredentials),
};

const mastodonAdapter: Adapter = {
  network: "mastodon",
  publish: (job, credentials) => publishToMastodon(job, credentials as MastodonCredentials),
};

const adapters: Partial<Record<Network, Adapter>> = {
  bluesky: blueskyAdapter,
  mastodon: mastodonAdapter,
};

/** The adapter for `network`, or null if this version cannot post there yet. */
export function adapterFor(network: Network): Adapter | null {
  return adapters[network] ?? null;
}
