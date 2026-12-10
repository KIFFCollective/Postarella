// SPDX-License-Identifier: AGPL-3.0-or-later
// Network connections: which networks Postarella can post to, and the encrypted
// credentials for networks connected by a form (Bluesky, Mastodon and Discord).
//
// Credentials are encrypted before they are stored and decrypted only to post.
// Nothing in this file returns them to a page or an MCP tool (SPEC section 7.3).

import { connections } from "@schema";
import { eq } from "void/db";
import { createBlueskySession, type BlueskyCredentials } from "../adapters/bluesky.ts";
import {
  parseWebhookUrl,
  verifyDiscordWebhook,
  type DiscordCredentials,
} from "../adapters/discord.ts";
import {
  normalizeInstanceUrl,
  verifyMastodon,
  type MastodonCredentials,
} from "../adapters/mastodon.ts";
import { NETWORK_NAMES, PublishError, type Network } from "../adapters/types.ts";
import { decryptText, encryptText } from "../crypto.ts";
import type { Database } from "../database.ts";
import { UserFacingError } from "../errors.ts";
import type { MastodonLimits } from "../limits.ts";

export interface Connection {
  network: Network;
  label: string;
  healthy: boolean;
}

/** Connected networks and whether their credentials last worked. */
export async function listConnections(database: Database): Promise<Connection[]> {
  const rows = await database.select().from(connections).orderBy(connections.network);
  return rows.map((row) => ({
    network: row.network as Network,
    label: row.label,
    healthy: row.status === "connected",
  }));
}

/**
 * Checks the handle and app password by signing in to Bluesky, then stores them
 * encrypted. Replaces any earlier Bluesky connection.
 */
export async function connectBluesky(
  database: Database,
  credentials: BlueskyCredentials,
  credentialsKey: string,
  now = new Date(),
): Promise<Connection> {
  const identifier = credentials.identifier.trim().replace(/^@/, "");
  const appPassword = credentials.appPassword.trim();
  if (identifier === "" || appPassword === "") {
    throw new UserFacingError("Enter your Bluesky handle and an app password.");
  }

  let handle: string;
  try {
    ({ handle } = await createBlueskySession({ identifier, appPassword }));
  } catch (error) {
    // PublishError messages are written to be shown; anything else is unexpected.
    if (error instanceof PublishError) throw new UserFacingError(error.message);
    throw error;
  }

  const stored: BlueskyCredentials = { identifier, appPassword };
  const row = {
    network: "bluesky",
    encryptedCredentials: await encryptText(JSON.stringify(stored), credentialsKey, "bluesky"),
    label: `@${handle}`,
    status: "connected",
    updatedAt: now.toISOString(),
  };
  await database
    .insert(connections)
    .values(row)
    .onConflictDoUpdate({ target: connections.network, set: row });

  return { network: "bluesky", label: row.label, healthy: true };
}

/**
 * Checks a Mastodon access token and reads the instance's character limit, then
 * stores the token encrypted and the limit as plain config. Replaces any earlier
 * Mastodon connection.
 */
export async function connectMastodon(
  database: Database,
  input: { instanceUrl: string; accessToken: string },
  credentialsKey: string,
  now = new Date(),
): Promise<Connection> {
  const instanceUrl = normalizeInstanceUrl(input.instanceUrl);
  const accessToken = input.accessToken.trim();
  if (!instanceUrl) {
    throw new UserFacingError("Enter your instance address, for example mastodon.social.");
  }
  if (accessToken === "") {
    throw new UserFacingError("Enter an access token.");
  }

  const credentials: MastodonCredentials = { instanceUrl, accessToken };
  let account;
  try {
    account = await verifyMastodon(credentials);
  } catch (error) {
    if (error instanceof PublishError) throw new UserFacingError(error.message);
    throw error;
  }

  const row = {
    network: "mastodon",
    encryptedCredentials: await encryptText(
      JSON.stringify(credentials),
      credentialsKey,
      "mastodon",
    ),
    label: `@${account.address}`,
    status: "connected",
    config: JSON.stringify(account.limits),
    updatedAt: now.toISOString(),
  };
  await database
    .insert(connections)
    .values(row)
    .onConflictDoUpdate({ target: connections.network, set: row });

  return { network: "mastodon", label: row.label, healthy: true };
}

/**
 * Checks a Discord channel webhook with a free GET (it posts nothing), then stores
 * its id, token and server id encrypted. The whole URL is the secret, so none of it
 * is kept in plain columns. Replaces any earlier Discord connection.
 */
export async function connectDiscord(
  database: Database,
  input: { webhookUrl: string },
  credentialsKey: string,
  now = new Date(),
): Promise<Connection> {
  const parsed = parseWebhookUrl(input.webhookUrl);
  if (!parsed) {
    throw new UserFacingError(
      "Paste a Discord webhook URL; it starts with https://discord.com/api/webhooks/.",
    );
  }

  let webhook;
  try {
    webhook = await verifyDiscordWebhook(parsed);
  } catch (error) {
    if (error instanceof PublishError) throw new UserFacingError(error.message);
    throw error;
  }

  const credentials: DiscordCredentials = { ...parsed, guildId: webhook.guildId };
  const row = {
    network: "discord",
    encryptedCredentials: await encryptText(JSON.stringify(credentials), credentialsKey, "discord"),
    // The webhook's name as set in Discord; it is not secret.
    label: webhook.name,
    status: "connected",
    updatedAt: now.toISOString(),
  };
  await database
    .insert(connections)
    .values(row)
    .onConflictDoUpdate({ target: connections.network, set: row });

  return { network: "discord", label: row.label, healthy: true };
}

/** The Mastodon instance's limits saved when it was connected, or null. */
export async function readMastodonLimits(database: Database): Promise<MastodonLimits | null> {
  const [row] = await database
    .select({ config: connections.config })
    .from(connections)
    .where(eq(connections.network, "mastodon"));
  return row?.config ? (JSON.parse(row.config) as MastodonLimits) : null;
}

/** Removes a network's stored credentials. Scheduled posts to it will fail. */
export async function disconnect(database: Database, network: Network): Promise<void> {
  await database.delete(connections).where(eq(connections.network, network));
}

/** True if credentials are stored for `network`, whether or not they last worked. */
export async function isConnected(database: Database, network: Network): Promise<boolean> {
  const [row] = await database
    .select({ network: connections.network })
    .from(connections)
    .where(eq(connections.network, network));
  return row !== undefined;
}

/** Decrypts the stored credentials for `network`, for the dispatcher only. */
export async function readCredentials(
  database: Database,
  network: Network,
  credentialsKey: string,
): Promise<unknown> {
  const [row] = await database.select().from(connections).where(eq(connections.network, network));
  if (!row) {
    throw new UserFacingError(`${NETWORK_NAMES[network]} is not connected.`);
  }
  try {
    return JSON.parse(await decryptText(row.encryptedCredentials, credentialsKey, network));
  } catch (error) {
    // A different CREDENTIALS_KEY or a damaged row. The cause is logged for the
    // operator; the owner gets the one thing they can do about it.
    console.error(`Could not decrypt the stored ${network} credentials:`, error);
    throw new UserFacingError(
      `The stored ${NETWORK_NAMES[network]} credentials could not be read. Reconnect ${NETWORK_NAMES[network]} on the Connections page.`,
    );
  }
}

/** Records that a network refused its stored credentials, so the dashboard says so. */
export async function markCredentialsRejected(
  database: Database,
  network: Network,
  now = new Date(),
): Promise<void> {
  await database
    .update(connections)
    .set({ status: "error", updatedAt: now.toISOString() })
    .where(eq(connections.network, network));
}
