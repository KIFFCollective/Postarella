// The adapters this version can post with. Mastodon, X and YouTube join in later
// milestones; until then they are refused when a post is scheduled.

import { publishToBluesky, type BlueskyCredentials } from "./bluesky.ts";
import type { Adapter, Network } from "./types.ts";

const blueskyAdapter: Adapter = {
  network: "bluesky",
  publish: (job, credentials) => publishToBluesky(job, credentials as BlueskyCredentials),
};

const adapters: Partial<Record<Network, Adapter>> = {
  bluesky: blueskyAdapter,
};

/** The adapter for `network`, or null if this version cannot post there yet. */
export function adapterFor(network: Network): Adapter | null {
  return adapters[network] ?? null;
}
