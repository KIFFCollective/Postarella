// SPDX-License-Identifier: AGPL-3.0-or-later
// Finds web links in post text. Bluesky needs their positions to make them
// clickable, and Mastodon counts each one as a fixed number of characters.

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
  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+/g)) {
    const url = trimTrailingPunctuation(match[0]);
    if (URL.canParse(url)) links.push({ url, index: match.index });
  }
  return links;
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
