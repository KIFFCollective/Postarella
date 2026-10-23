// The MCP tools Postarella offers. Tools stay thin: business logic belongs in
// server/services/* (from M1 onwards).

import { McpServer } from "@modelcontextprotocol/server";
import { listConnections } from "./services/connections.ts";

export function createPostarellaMcpServer(): McpServer {
  const server = new McpServer({ name: "postarella", version: "0.0.0" });

  server.registerTool(
    "list_connections",
    {
      description:
        "List the social networks this Postarella can post to, and whether each is healthy.",
    },
    async () => {
      const connections = await listConnections();
      return {
        content: [{ type: "text", text: JSON.stringify({ connections }) }],
      };
    },
  );

  return server;
}
