// SPDX-License-Identifier: AGPL-3.0-or-later
// Manual smoke test for the Bluesky adapter: publishes one real post.
// Use a throwaway account. Never run in CI (SPEC section 15).
//
//   BLUESKY_SMOKE_IDENTIFIER=you.bsky.social BLUESKY_SMOKE_APP_PASSWORD=xxxx-xxxx-xxxx-xxxx \
//     node scripts/smoke-bluesky.ts
//
// Prints the post's link, never the credentials.

import { publishToBluesky } from "../server/adapters/bluesky.ts";

const identifier = process.env.BLUESKY_SMOKE_IDENTIFIER;
const appPassword = process.env.BLUESKY_SMOKE_APP_PASSWORD;
if (!identifier || !appPassword) {
  console.error("Set BLUESKY_SMOKE_IDENTIFIER and BLUESKY_SMOKE_APP_PASSWORD first.");
  process.exit(1);
}

const text = `Postarella smoke test ${new Date().toISOString()} with a link: https://example.com/cheese.`;
const result = await publishToBluesky(
  { text, media: [], idempotencyKey: crypto.randomUUID() },
  { identifier, appPassword },
);
console.log(`Posted: ${result.url}`);
console.log("Open it and check that the link is clickable and stops before the full stop.");
