// SPDX-License-Identifier: AGPL-3.0-or-later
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
  // Media limits (configuration.media_attachments and statuses.max_media_attachments).
  // Added in M4, so a connection saved before then lacks them until Mastodon is
  // reconnected; MASTODON_MEDIA_FALLBACK is used meanwhile.
  maxMediaAttachments?: number;
  imageSizeLimit?: number;
  descriptionLimit?: number;
  supportedMimeTypes?: string[];
}

/** Every post may carry at most this many images, on every network. */
export const MAX_IMAGES_PER_POST = 4;

// Bluesky: app.bsky.embed.images allows 4 images of up to 2,000,000 bytes each
// (lexicon in github.com/bluesky-social/atproto, packages/api/lexicons, checked
// 2026-12-07). Alt text has no length limit there.
export const BLUESKY_MAX_IMAGE_BYTES = 2_000_000;

// X: a simple upload takes JPEG, PNG, GIF or WebP up to 5 MB; an animated GIF must be
// the only media in its post; alt text is at most 1000 characters. Sources:
// docs.x.com upload-media, media-upload-chunked, create-media-metadata (2026-12-07).
export const X_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const X_MAX_ALT_TEXT = 1000;

// Discord: message content is "up to 2000 characters" and attachment alt text "max
// 1024 characters" (docs.discord.com, resources/webhook, checked 2026-12-07). The
// docs do not say how characters are counted; JavaScript string length (UTF-16 code
// units) is never smaller than a count of code points or graphemes, so it is the
// safe choice. Images are capped at 8 MiB each, below Discord's 20 MiB, because every
// image travels in one request: this keeps memory low and the request under 25 MiB
// (Operator decision, DECISIONS 2026-12-07).
export const DISCORD_MAX_CHARACTERS = 2000;
export const DISCORD_MAX_ALT_TEXT = 1024;
export const DISCORD_MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/**
 * Used only when a Mastodon connection predates M4. These are mastodon.social's
 * values from docs.joinmastodon.org/entities/Instance (checked 2026-12-07); the real
 * values are read from the instance whenever Mastodon is connected.
 */
export const MASTODON_MEDIA_FALLBACK = {
  maxMediaAttachments: 4,
  imageSizeLimit: 16 * 1024 * 1024,
  descriptionLimit: 1500,
};

/** What the limits need to know about one image. */
export interface MediaFacts {
  mime: string;
  bytes: number;
  altText: string;
}

/**
 * Returns a message explaining why `text` cannot go to `network`, or null if it can.
 * `mastodon` must be given when checking Mastodon text.
 */
export function checkText(
  network: Network,
  text: string,
  mastodon: MastodonLimits | null = null,
  hasMedia = false,
): string | null {
  const name = NETWORK_NAMES[network];
  // Every network accepts a post that is only images; without images a post
  // needs some text.
  if (text.trim() === "" && !hasMedia) {
    return `${name} posts need some text or an image.`;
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

  if (network === "discord" && text.length > DISCORD_MAX_CHARACTERS) {
    return `${name} allows ${DISCORD_MAX_CHARACTERS} characters; this text has ${text.length}.`;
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

/**
 * Returns a message explaining why these images cannot go to `network`, or null if
 * they can. Images are never resized or converted (out of scope in v1), so a file
 * that is too large is refused here rather than failing when it is sent.
 */
export function checkMedia(
  network: Network,
  media: MediaFacts[],
  mastodon: MastodonLimits | null = null,
): string | null {
  if (media.length === 0) return null;
  const name = NETWORK_NAMES[network];
  if (media.length > MAX_IMAGES_PER_POST) {
    return `A post can have at most ${MAX_IMAGES_PER_POST} images.`;
  }

  if (network === "bluesky") {
    return checkEach(media, name, BLUESKY_MAX_IMAGE_BYTES, null);
  }

  if (network === "x") {
    if (media.length > 1 && media.some((item) => item.mime === "image/gif")) {
      return `${name} only allows a GIF on its own, without other images.`;
    }
    return checkEach(media, name, X_MAX_IMAGE_BYTES, X_MAX_ALT_TEXT);
  }

  if (network === "discord") {
    return checkEach(media, name, DISCORD_MAX_IMAGE_BYTES, DISCORD_MAX_ALT_TEXT);
  }

  if (network === "mastodon") {
    const limits = { ...MASTODON_MEDIA_FALLBACK, ...mastodon };
    if (media.length > limits.maxMediaAttachments) {
      return `Your ${name} instance allows ${limits.maxMediaAttachments} images per post.`;
    }
    const unsupported = media.find(
      (item) => limits.supportedMimeTypes && !limits.supportedMimeTypes.includes(item.mime),
    );
    if (unsupported) return `Your ${name} instance does not accept ${unsupported.mime} files.`;
    return checkEach(media, name, limits.imageSizeLimit, limits.descriptionLimit);
  }

  return `${name} does not take images in this version.`;
}

function checkEach(
  media: MediaFacts[],
  name: string,
  maxBytes: number,
  maxAltText: number | null,
): string | null {
  for (const [index, item] of media.entries()) {
    const position = `Image ${index + 1}`;
    if (item.bytes > maxBytes) {
      return `${position} is ${megabytes(item.bytes)}; ${name} allows up to ${megabytes(maxBytes)}. Postarella does not shrink images, so use a smaller file.`;
    }
    if (maxAltText !== null && item.altText.length > maxAltText) {
      return `${position}'s alt text is ${item.altText.length} characters; ${name} allows ${maxAltText}.`;
    }
  }
  return null;
}

function megabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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
