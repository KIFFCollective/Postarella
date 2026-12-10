// SPDX-License-Identifier: AGPL-3.0-or-later
// The MCP tools Postarella offers. Tools stay thin: they check the input shape,
// call a service, and turn the result into text. Business logic lives in
// server/services/* (SPEC section 4, principle 7).
//
// Tool results never include credentials or raw responses from other services
// (SPEC section 12). Errors written for people (UserFacingError) are returned as
// tool errors so the AI client can explain them; anything else is a server error.

import { McpServer } from "@modelcontextprotocol/server";
import { db } from "void/db";
import { storage } from "void/storage";
import { z } from "zod";
import { UserFacingError } from "./errors.ts";
import { NETWORKS } from "./adapters/types.ts";
import { listConnections } from "./services/connections.ts";
import { cancelPost, retryFailed } from "./services/deliveries.ts";
import { MAX_ALT_TEXT_LENGTH, uploadMediaFromUrl } from "./services/media.ts";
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
    "upload_media",
    {
      description:
        "Download an image from a public https URL and store it for a post. Accepts " +
        "JPEG, PNG, GIF and WebP up to 20 MB. Returns a media id to pass to " +
        "schedule_post in media_ids. Always give alt text describing the image for " +
        "people who cannot see it. Images are not resized: Bluesky takes up to 2 MB, " +
        "X up to 5 MB and Discord up to 8 MB, and schedule_post refuses larger files " +
        "for those networks.",
      inputSchema: z.object({
        url: z.string().describe("A public https URL of the image."),
        alt_text: z
          .string()
          .max(MAX_ALT_TEXT_LENGTH)
          .optional()
          .describe(
            "A description of the image for screen readers. X allows 1000 characters and Discord 1024.",
          ),
      }),
    },
    ({ url, alt_text }) => respond(() => uploadMediaFromUrl(db, storage, url, alt_text ?? "")),
  );

  server.registerTool(
    "schedule_post",
    {
      description:
        "Schedule a post to one or more connected networks. Returns the post with one " +
        "delivery per network (per part, for a thread with `replies`). Posts go out " +
        "within about a minute of their time and can be checked with get_post.",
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

  server.registerTool(
    "cancel_post",
    {
      description:
        "Cancel a post's deliveries that have not been sent yet, every part of a thread " +
        "included. Deliveries already sending, sent or failed are left as they are.",
      inputSchema: z.object({ post_id: z.string().describe("The post id from schedule_post.") }),
    },
    ({ post_id }) => respond(async () => ({ canceled: await cancelPost(db, post_id) })),
  );

  server.registerTool(
    "retry_failed",
    {
      description:
        "Send a post's failed deliveries again on the next dispatcher run. Sent " +
        "deliveries are never touched. Optionally retry one network or one part of a " +
        "thread only; later parts were held back and follow the retried part. A delivery " +
        "whose error says it may or may not have been published could already be " +
        "live; check the network before retrying it.",
      inputSchema: z.object({
        post_id: z.string().describe("The post id from schedule_post."),
        network: z.enum(NETWORKS).optional().describe("Retry only this network."),
        part: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Retry only this part of a thread (1 is the first post)."),
      }),
    },
    ({ post_id, network, part }) =>
      respond(async () => ({
        retried: await retryFailed(db, post_id, { network: network ?? null, part: part ?? null }),
      })),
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
