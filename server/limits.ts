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

// X counts "weighted" characters. Source: docs.x.com/fundamentals/counting-characters
// and twitter-text config/v3.json (checked 2026-12-03). Text is NFC-normalised; code
// points in these ranges count 1, all others 2; every emoji counts 2; every URL 23.
// Accounts with X Premium may post more; Postarella always applies 280.
export const X_MAX_WEIGHTED = 280;
export const X_URL_LENGTH = 23;
const X_LIGHT_RANGES: [number, number][] = [
  [0x0000, 0x10ff],
  [0x2000, 0x200d],
  [0x2010, 0x201f],
  [0x2032, 0x2037],
];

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

  if (network === "x") {
    const length = countXCharacters(text);
    if (length > X_MAX_WEIGHTED) {
      return `${name} allows ${X_MAX_WEIGHTED} characters; this text counts as ${length} (links count 23, emoji and most non-Latin characters count 2).`;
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

/**
 * Counts text the way X does (twitter-text v3 weighting). Links are found with the
 * same rule as Mastodon (http and https only). X also links bare domains such as
 * "example.com"; those are counted by their characters here, so the count can be a
 * little off for them. If it is, X refuses the post and the delivery fails clearly.
 */
export function countXCharacters(text: string): number {
  const normalized = text.normalize("NFC");
  let total = 0;
  let position = 0;
  for (const { url, index } of findLinks(normalized)) {
    total += weighText(normalized.slice(position, index)) + X_URL_LENGTH;
    position = index + url.length;
  }
  return total + weighText(normalized.slice(position));
}

/** True if X will count this text as a post "with URL", which costs more. */
export function hasXLink(text: string): boolean {
  return findLinks(text).length > 0;
}

function weighText(text: string): number {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  let total = 0;
  for (const { segment } of segmenter.segment(text)) {
    // An emoji counts 2 however many code points it has (skin tones, ZWJ sequences).
    if (isEmoji(segment)) {
      total += 2;
      continue;
    }
    for (const character of segment) total += isLight(character.codePointAt(0)!) ? 1 : 2;
  }
  return total;
}

function isLight(codePoint: number): boolean {
  return X_LIGHT_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end);
}

/**
 * Whether a grapheme is shown as an emoji. Flags and keycaps (1FE0F20E3) always are.
 * Characters such as © and ® are emoji only with the emoji presentation selector
 * (U+FE0F); without it they are ordinary 1-weight characters.
 */
function isEmoji(segment: string): boolean {
  if (/\p{Regional_Indicator}|⃣/u.test(segment)) return true;
  if (!/\p{Extended_Pictographic}/u.test(segment)) return false;
  if (segment.includes("️")) return true;
  // Code points on purpose: each one is checked on its own.
  return Array.from(segment).some(
    (character) =>
      /\p{Extended_Pictographic}/u.test(character) && !isLight(character.codePointAt(0)!),
  );
}
