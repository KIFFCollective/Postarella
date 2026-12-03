// Per-network rules for post text, checked before any delivery row is created
// (SPEC section 10). A post that breaks a rule is refused with a clear message.
// Text is never shortened silently.

import { NETWORK_NAMES, type Network } from "./adapters/types.ts";
import { findLinks } from "./links.ts";

// Bluesky counts graphemes (what a reader sees as one character) and also caps the
// UTF-8 size. Source: app.bsky.feed.post lexicon (text: maxGraphemes 300,
// maxLength 3000), checked 2026-12-03.
export const BLUESKY_MAX_GRAPHEMES = 300;
export const BLUESKY_MAX_BYTES = 3000;

/**
 * Limits a Mastodon instance reports in GET /api/v2/instance
 * (configuration.statuses). Every instance can set its own, so they are read when
 * Mastodon is connected and never assumed (SPEC section 11).
 */
export interface MastodonLimits {
  maxCharacters: number;
  charactersReservedPerUrl: number;
}

/**
 * Returns a message explaining why `text` cannot go to `network`, or null if it can.
 * `mastodon` must be given when checking Mastodon text.
 */
export function checkText(
  network: Network,
  text: string,
  mastodon: MastodonLimits | null = null,
): string | null {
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

  if (network === "mastodon") {
    if (!mastodon) {
      return `${name} limits are unknown. Reconnect ${name} on the Connections page.`;
    }
    const length = countMastodonCharacters(text, mastodon.charactersReservedPerUrl);
    if (length > mastodon.maxCharacters) {
      return `Your ${name} instance allows ${mastodon.maxCharacters} characters; this text counts as ${length}.`;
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

/**
 * Counts text the way Mastodon does (app/validators/status_length_validator.rb,
 * read 2026-12-03): graphemes, with every http(s) link counted as a fixed number of
 * characters and every "@user@instance" mention counted as "@user".
 *
 * Mastodon finds links and mentions with its own parser, so this can differ on
 * unusual text. If it does, Mastodon refuses the post and the delivery fails with
 * a clear message; nothing is published by mistake.
 */
export function countMastodonCharacters(text: string, charactersReservedPerUrl: number): number {
  let countable = "";
  let position = 0;
  for (const { url, index } of findLinks(text)) {
    countable += text.slice(position, index) + "x".repeat(charactersReservedPerUrl);
    position = index + url.length;
  }
  countable += text.slice(position);

  const withShortMentions = countable.replace(/@(\w+)@[\w.-]+\w/g, "@$1");
  return countGraphemes(withShortMentions);
}
