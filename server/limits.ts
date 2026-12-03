// Per-network rules for post text, checked before any delivery row is created
// (SPEC section 10). A post that breaks a rule is refused with a clear message.
// Text is never shortened silently.

import { NETWORK_NAMES, type Network } from "./adapters/types.ts";

// Bluesky counts graphemes (what a reader sees as one character) and also caps the
// UTF-8 size. Source: app.bsky.feed.post lexicon (text: maxGraphemes 300,
// maxLength 3000), checked 2026-12-03.
export const BLUESKY_MAX_GRAPHEMES = 300;
export const BLUESKY_MAX_BYTES = 3000;

/** Returns a message explaining why `text` cannot go to `network`, or null if it can. */
export function checkText(network: Network, text: string): string | null {
  const name = NETWORK_NAMES[network];
  // Without media (M4) a post needs some text on every network.
  if (text.trim() === "") {
    return `${name} posts need some text.`;
  }

  if (network === "bluesky") {
    const graphemes = countGraphemes(text);
    if (graphemes > BLUESKY_MAX_GRAPHEMES) {
      return `${name} allows ${BLUESKY_MAX_GRAPHEMES} characters; this text has ${graphemes}.`;
    }
    const bytes = new TextEncoder().encode(text).length;
    if (bytes > BLUESKY_MAX_BYTES) {
      return `${name} allows ${BLUESKY_MAX_BYTES} bytes of text; this text has ${bytes}.`;
    }
  }

  return null;
}

/** Counts user-perceived characters, so an emoji with modifiers counts as one. */
export function countGraphemes(text: string): number {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let count = 0;
  for (const _ of segmenter.segment(text)) count++;
  return count;
}
