// SPDX-License-Identifier: AGPL-3.0-or-later
// The MCP endpoint that Claude (or another MCP client) talks to.
//
// Stateless: every request builds a fresh MCP server, so nothing is kept between
// requests and no Durable Objects are needed.
//
// Auth: `requireMcpAuth` checks the OAuth access token (signature, issuer, audience,
// expiry). Without a valid token it answers 401 with a `WWW-Authenticate` header
// pointing at our protected resource metadata, which is how Claude discovers where
// to log in.

import { defineHandler } from "void";
import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createPostarellaMcpServer } from "../server/mcp-server.ts";
import { mcpResourceUrl } from "../server/mcp-resource.ts";
import { getAuth } from "void/auth";

// `legacy: "stateless"` (the SDK default) also serves clients still on the 2025
// protocol, in case Claude has not moved to the 2026-07-28 revision yet.
const mcpHandler = createMcpHandler(createPostarellaMcpServer, { legacy: "stateless" });

export const POST = defineHandler(async (c) => {
  const auth = getAuth(c);
  const handleAuthorizedRequest = requireMcpAuth(auth, (request) => mcpHandler.fetch(request), {
    resource: mcpResourceUrl(c.req.url),
  });
  return handleAuthorizedRequest(c.req.raw);
});

// The stateless MCP transport only uses POST. GET would open a server-to-client
// stream, which this server does not offer.
export const GET = defineHandler(() => {
  return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
});
