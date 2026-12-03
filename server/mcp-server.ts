// The MCP tools Postarella offers. Tools stay thin: they check the input shape,
// call a service, and turn the result into text. Business logic lives in
// server/services/* (SPEC section 4, principle 7).
//
// Tool results never include credentials or raw responses from other services
// (SPEC section 12). Errors written for people (UserFacingError) are returned as
// tool errors so the AI client can explain them; anything else is a server error.

import { McpServer } from "@modelcontextprotocol/server";
import { db } from "void/db";
import { z } from "zod";
import { UserFacingError } from "./errors.ts";
import { listConnections } from "./services/connections.ts";
import { getPost, listQueue, schedulePost, schedulePostInput } from "./services/posts.ts";

export function createPostarellaMcpServer(): McpServer {
  const server = new McpServer({ name: "postarella", version: "0.0.0" });

  server.registerTool(
    "list_connections",
    {
      description:
        "List the social networks this Postarella can post to, and whether each is healthy.",
    },
    () => respond(async () => ({ connections: await listConnections(db) })),
  );

  server.registerTool(
    "schedule_post",
    {
      description:
        "Schedule a post to one or more connected networks. Returns the post with one " +
        "delivery per network. Posts go out within about a minute of their time and " +
        "can be checked with get_post.",
      inputSchema: schedulePostInput,
    },
    (input) => respond(() => schedulePost(db, input)),
  );

  server.registerTool(
    "list_queue",
    {
      description:
        "List upcoming deliveries (pending or sending, soonest first) and the most " +
        "recent finished ones (sent, failed or canceled).",
    },
    () => respond(() => listQueue(db)),
  );

  server.registerTool(
    "get_post",
    {
      description: "Get one post with the status, link and any error for each network.",
      inputSchema: z.object({ post_id: z.string().describe("The post id from schedule_post.") }),
    },
    ({ post_id }) =>
      respond(async () => {
        const post = await getPost(db, post_id);
        if (!post) throw new UserFacingError(`No post has the id ${post_id}.`);
        return post;
      }),
  );

  return server;
}

/** Runs a service call and formats its result, or its readable error, for MCP. */
async function respond(work: () => Promise<unknown>) {
  try {
    const result = await work();
    return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
  } catch (error) {
    if (error instanceof UserFacingError) {
      return { content: [{ type: "text" as const, text: error.message }], isError: true };
    }
    throw error;
  }
}
