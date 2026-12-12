// SPDX-License-Identifier: AGPL-3.0-or-later
// Finds web links in post text. Bluesky needs their positions to make them
// clickable, Mastodon and X count each one as a fixed number of characters, and X
// charges more for a post with one. The server and the Compose page both use this.

import tlds from "tlds";

export interface FoundLink {
  url: string;
  /** Position of the link in the string, in JavaScript (UTF-16) units. */
  index: number;
}

/**
 * Links that start with http:// or https://. Text without a scheme
 * ("example.com") is not treated as a link, which matches Mastodon's counting.
 */
export function findLinks(text: string): FoundLink[] {
  const links: FoundLink[] = [];
  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    const url = trimTrailingPunctuation(match[0]);
    if (URL.canParse(url)) links.push({ url, index: match.index });
  }
  return links;
}

// A bare domain such as "example.com/page", following twitter-text 3.1.0, the library X
// publishes. Only Latin letters and digits make a name, it must end in a real top-level
// domain, and it is not a link right after "@", "#", "$", ".", "/", "-" or "_", which
// keeps email addresses and file paths out.
// A file name such as "main.py" is a link to X, so it is one here too (docs/DECISIONS.md).
const LETTER = "[\\p{Script=Latin}0-9]";
// Only a subdomain may contain "_"; the name just before the top-level domain may not.
const SUBDOMAIN = `${LETTER}(?:[\\p{Script=Latin}0-9_-]*${LETTER})?`;
const NAME = `${LETTER}(?:[\\p{Script=Latin}0-9-]*${LETTER})?`;
// Longest first, so "community" is not read as "com".
const TLD = [...tlds].sort((a, b) => b.length - a.length).join("|");
const BARE_LINK = new RegExp(
  `(?<![\\p{Script=Latin}0-9@＠$#＃_./-])(?:${SUBDOMAIN}\\.)*${NAME}\\.(?:${TLD})(?![a-z0-9@+-])` +
    // An optional port, then an optional path or query.
    `(?::[0-9]+)?(?:[/?][^\\s<>"]*)?`,
  "giu",
);

/**
 * Links as X sees them: those with http:// or https://, and bare domains such as
 * "example.com". In order of position.
 */
export function findXLinks(text: string): FoundLink[] {
  const links = findLinks(text);
  // Look for bare domains only outside the links already found.
  const bare: FoundLink[] = [];
  let start = 0;
  for (const next of [...links, { url: "", index: text.length }]) {
    for (const match of text.slice(start, next.index).matchAll(BARE_LINK)) {
      bare.push({ url: trimTrailingPunctuation(match[0]), index: start + match.index });
    }
    start = next.index + next.url.length;
  }
  return [...links, ...bare].sort((a, b) => a.index - b.index);
}

// "See https://example.com." should link "https://example.com", not the full stop.
// A closing bracket is kept when the link also opened one, as in Wikipedia URLs.
function trimTrailingPunctuation(url: string): string {
  let result = url;
  while (/[.,;:!?'")\]]$/.test(result)) {
    const last = result.at(-1);
    if (last === ")" && countOf(result, "(") >= countOf(result, ")")) break;
    if (last === "]" && countOf(result, "[") >= countOf(result, "]")) break;
    result = result.slice(0, -1);
  }
  return result;
}

function countOf(text: string, character: string): number {
  return text.split(character).length - 1;
}
