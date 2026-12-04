// X connection status. X tokens live in Better Auth's `account` table (encrypted by
// `account.encryptOAuthTokens`); this file keeps the `connections` row that the
// dashboard, the MCP tools and scheduling read, so X appears beside Bluesky and
// Mastodon with a label and a health state.

import { accountTable } from "@auth-schema";
import { connections } from "@schema";
import { eq } from "void/db";
import type { Database } from "../database.ts";

export const X_PROVIDER_ID = "twitter";

/** Called when the owner links X. Replaces any earlier X row. */
export async function recordXConnected(
  database: Database,
  username: string,
  now = new Date(),
): Promise<void> {
  const row = {
    network: "x",
    // X has no Postarella-held credentials; its tokens are in Better Auth.
    encryptedCredentials: "",
    label: `@${username}`,
    status: "connected",
    config: null,
    updatedAt: now.toISOString(),
  };
  await database
    .insert(connections)
    .values(row)
    .onConflictDoUpdate({ target: connections.network, set: row });
}

/** Sets the X row's health. Does nothing if X is not connected. */
export async function setXHealthy(
  database: Database,
  healthy: boolean,
  now = new Date(),
): Promise<void> {
  await database
    .update(connections)
    .set({ status: healthy ? "connected" : "error", updatedAt: now.toISOString() })
    .where(eq(connections.network, "x"));
}

/** The owner's linked X account in Better Auth, or null. */
export async function findXAccount(
  database: Database,
): Promise<{ accountId: string; userId: string } | null> {
  const [row] = await database
    .select({ accountId: accountTable.id, userId: accountTable.userId })
    .from(accountTable)
    .where(eq(accountTable.providerId, X_PROVIDER_ID))
    .limit(1);
  return row ?? null;
}
