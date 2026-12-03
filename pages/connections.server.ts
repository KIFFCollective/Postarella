// Connections: which networks are connected, and the Bluesky setup form.
//
// The page never sends stored credentials to the browser: the loader returns only
// the label and health of each connection.

import { defineHandler, type InferProps } from "void";
import { getUser, requireAuth } from "void/auth";
import { db } from "void/db";
import { env } from "void/env";
import { ValidationError } from "void/handler";
import { z } from "zod";
import { UserFacingError } from "../server/errors.ts";
import { connectBluesky, disconnect, listConnections } from "../server/services/connections.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  if (!getUser()) {
    return c.redirect("/sign-in");
  }
  const connections = await listConnections(db);
  return { bluesky: connections.find((connection) => connection.network === "bluesky") ?? null };
});

export const actions = {
  connectBluesky: defineHandler.withValidator({
    body: z.object({
      identifier: z.string().min(1, "Enter your Bluesky handle."),
      appPassword: z.string().min(1, "Enter an app password."),
    }),
  })(async (c, { body }) => {
    // Actions are reachable by any POST, so each one checks the owner itself.
    requireAuth(c);
    try {
      await connectBluesky(db, body, env.CREDENTIALS_KEY);
    } catch (error) {
      if (error instanceof UserFacingError) {
        throw new ValidationError({ appPassword: error.message });
      }
      throw error;
    }
  }),

  disconnectBluesky: defineHandler(async (c) => {
    requireAuth(c);
    await disconnect(db, "bluesky");
  }),
};
