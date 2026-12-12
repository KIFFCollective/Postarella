// SPDX-License-Identifier: AGPL-3.0-or-later
// Network names for dashboard pages. Kept here because .svelte files run in the
// browser and must not import server modules.
export const NETWORK_NAMES: Record<string, string> = {
  bluesky: "Bluesky",
  discord: "Discord",
  mastodon: "Mastodon",
  x: "X",
  youtube: "YouTube",
};
