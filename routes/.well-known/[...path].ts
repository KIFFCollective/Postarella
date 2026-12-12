// SPDX-License-Identifier: AGPL-3.0-or-later
// OAuth discovery documents that MCP clients fetch before logging in:
// - /.well-known/oauth-protected-resource/mcp     (RFC 9728, which server protects /mcp)
// - /.well-known/oauth-authorization-server/...   (RFC 8414, where to log in)
// - /.well-known/openid-configuration/...         (OpenID Connect equivalent)
//
// Better Auth builds these documents itself, but Void only forwards /api/auth/* to
// it. These URLs live at the site root, so we pass them through unchanged. Better
// Auth's plugins recognise them by their full path.

import { defineHandler } from "void";
import { getAuth } from "void/auth";

const OAUTH_DISCOVERY_PREFIXES = [
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-authorization-server",
  "/.well-known/openid-configuration",
];

function isOAuthDiscoveryPath(pathname: string): boolean {
  return OAUTH_DISCOVERY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export const GET = defineHandler(async (c) => {
  if (!isOAuthDiscoveryPath(c.req.path)) {
    return c.notFound();
  }
  return getAuth(c).handler(c.req.raw);
});
