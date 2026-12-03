// Connections: which networks are connected, and the Bluesky and Mastodon forms.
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
import {
  connectBluesky,
  connectMastodon,
  disconnect,
  listConnections,
} from "../server/services/connections.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  if (!getUser()) {
    return c.redirect("/sign-in");
  }
  const connections = await listConnections(db);
  const find = (network: string) =>
    connections.find((connection) => connection.network === network) ?? null;
  return { bluesky: find("bluesky"), mastodon: find("mastodon") };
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

  connectMastodon: defineHandler.withValidator({
    body: z.object({
      instanceUrl: z.string().min(1, "Enter your instance address."),
      accessToken: z.string().min(1, "Enter an access token."),
    }),
  })(async (c, { body }) => {
    requireAuth(c);
    try {
      await connectMastodon(db, body, env.CREDENTIALS_KEY);
    } catch (error) {
      if (error instanceof UserFacingError) {
        throw new ValidationError({ accessToken: error.message });
      }
      throw error;
    }
  }),

  disconnectMastodon: defineHandler(async (c) => {
    requireAuth(c);
    await disconnect(db, "mastodon");
  }),
};
