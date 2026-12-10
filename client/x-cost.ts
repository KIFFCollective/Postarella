// SPDX-License-Identifier: AGPL-3.0-or-later
// The X cost warning for the Compose page. The server makes the same check when a post
// is scheduled (costWarnings in server/services/posts.ts, links from server/links.ts);
// this copy only shows it early. Pages run in the browser and do not import server code.

export const X_COST_WARNING =
  "This X post contains a link. X charges about $0.20 for a post with a link, instead of $0.015.";

export function hasLink(text: string): boolean {
  return /https?:\/\/[^\s<>"]/.test(text);
}
