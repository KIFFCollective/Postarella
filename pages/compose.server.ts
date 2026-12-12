// SPDX-License-Identifier: AGPL-3.0-or-later
// Compose: write a post (and optionally replies, making a thread), pick networks,
// optionally give a network its own text, attach images from the Cellar, and choose
// a time. It uses the same input schema and service as the MCP tool
// schedule_post, so both follow the same rules.

import { defineHandler, type InferProps } from "void";
import { getUser, requireAuth } from "void/auth";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { OverrideTextError, UserFacingError } from "../server/errors.ts";
import { listConnections } from "../server/services/connections.ts";
import { listMedia } from "../server/services/media.ts";
import { schedulePost, schedulePostInput } from "../server/services/posts.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  if (!getUser()) {
    return c.redirect("/sign-in");
  }
  const connections = await listConnections(db);
  return {
    networks: connections.map((connection) => connection.network),
    media: await listMedia(db),
  };
});

export const action = defineHandler.withValidator({ body: schedulePostInput })(async (
  c,
  { body },
) => {
  requireAuth(c);
  try {
    const post = await schedulePost(db, body);
    return c.redirect(`/posts/${post.id}`);
  } catch (error) {
    if (error instanceof OverrideTextError) {
      // Keyed like the input field, so the page can put each message at its box.
      throw new ValidationError(
        Object.fromEntries(
          Object.entries(error.byNetwork).map(([network, message]) => [
            `text_overrides.${network}`,
            message,
          ]),
        ),
      );
    }
    if (error instanceof UserFacingError) {
      throw new ValidationError({ text: error.message });
    }
    throw error;
  }
});
