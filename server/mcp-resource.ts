// SPDX-License-Identifier: AGPL-3.0-or-later
// The MCP endpoint's URL is also its OAuth "resource" identifier: access tokens are
// issued for exactly this URL, and the MCP route only accepts tokens issued for it.

export const MCP_PATH = "/mcp";

/** The MCP endpoint URL for the origin of the given request URL. */
export function mcpResourceUrl(requestUrl: string): string {
  return new URL(MCP_PATH, requestUrl).href;
}
