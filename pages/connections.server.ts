// SPDX-License-Identifier: AGPL-3.0-or-later
// Connections: which networks are connected, and the Bluesky, Mastodon and Discord
// forms.
//
// The page never sends stored credentials to the browser: the loader returns only
// the label and health of each connection.

import { defineHandler, type InferProps } from "void";
import { getAuth, getUser, requireAuth } from "void/auth";
import { db } from "void/db";
import { env } from "void/env";
import { ValidationError } from "void/handler";
import { z } from "zod";
import { UserFacingError } from "../server/errors.ts";
import {
  connectBluesky,
  connectDiscord,
  connectMastodon,
  disconnect,
  listConnections,
} from "../server/services/connections.ts";
import { findXAccount } from "../server/services/x-account.ts";
import { X_PROVIDER_ID } from "../server/services/x-connection.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  if (!getUser()) {
    return c.redirect("/sign-in");
  }
  const connections = await listConnections(db);
  const find = (network: string) =>
    connections.find((connection) => connection.network === network) ?? null;
  return {
    bluesky: find("bluesky"),
    mastodon: find("mastodon"),
    discord: find("discord"),
    x: find("x"),
    // X is optional at deploy time (SPEC section 17 item 2).
    xConfigured: Boolean(env.X_CLIENT_ID && env.X_CLIENT_SECRET),
    callbackUrl: `${new URL(c.req.url).origin}/api/auth/callback/${X_PROVIDER_ID}`,
  };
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

  connectDiscord: defineHandler.withValidator({
    body: z.object({
      webhookUrl: z.string().min(1, "Paste a webhook URL."),
    }),
  })(async (c, { body }) => {
    requireAuth(c);
    try {
      await connectDiscord(db, body, env.CREDENTIALS_KEY);
    } catch (error) {
      if (error instanceof UserFacingError) {
        throw new ValidationError({ webhookUrl: error.message });
      }
      throw error;
    }
  }),

  disconnectDiscord: defineHandler(async (c) => {
    requireAuth(c);
    await disconnect(db, "discord");
  }),

  // Connecting X happens in the browser through Better Auth's linkSocial (see the
  // page). Disconnecting removes both Better Auth's account and the status row.
  disconnectX: defineHandler(async (c) => {
    requireAuth(c);
    const account = await findXAccount(db);
    if (account) {
      await getAuth(c).api.unlinkAccount({
        headers: c.req.raw.headers,
        body: { accountId: account.accountId },
      });
    }
    await disconnect(db, "x");
  }),

  // Health check that spends nothing: refreshing a token is free on X, and the X
  // provider's refresh function records whether X accepted it.
  checkX: defineHandler(async (c) => {
    requireAuth(c);
    const account = await findXAccount(db);
    if (!account) throw new ValidationError({ x: "X is not connected." });
    try {
      await getAuth(c).api.refreshToken({
        headers: c.req.raw.headers,
        body: { accountId: account.accountId },
      });
    } catch {
      throw new ValidationError({
        x: "X did not refresh the token. If it says Reconnect X above, connect X again.",
      });
    }
  }),
};
