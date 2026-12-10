// SPDX-License-Identifier: AGPL-3.0-or-later
// Gets the owner's X access token from Better Auth, for the dispatcher.
//
// Better Auth refreshes the token when it is about to expire. The refreshLock plugin
// makes sure only one request refreshes at a time; a request that finds a refresh
// already running gets CredentialsBusyError, and its delivery waits for the next run.

import type { Database } from "../database.ts";
import { UserFacingError } from "../errors.ts";
import { CredentialsBusyError } from "./deliveries.ts";
import { findXAccount } from "./x-account.ts";

/** The part of Better Auth's server API this file uses. */
export interface AccessTokenApi {
  getAccessToken(input: {
    body: { accountId: string; userId: string };
  }): Promise<{ accessToken?: string }>;
}

const REFRESH_IN_PROGRESS = "REFRESH_IN_PROGRESS";

export async function getXAccessToken(database: Database, api: AccessTokenApi): Promise<string> {
  const account = await findXAccount(database);
  if (!account) {
    throw new UserFacingError("X is not connected. Connect X on the Connections page.");
  }
  try {
    const { accessToken } = await api.getAccessToken({ body: account });
    if (!accessToken) throw new Error("Better Auth returned no access token.");
    return accessToken;
  } catch (error) {
    if (errorCode(error) === REFRESH_IN_PROGRESS) {
      throw new CredentialsBusyError("X's token is being refreshed by another request.");
    }
    // Why it failed (revoked, or X unreachable) was recorded by the X provider's
    // refresh function, which marks X "Reconnect X" on the Connections page.
    console.error("Could not get an X access token:", errorCode(error) ?? error);
    throw new UserFacingError(
      "Could not get an X access token. If the Connections page asks you to reconnect X, do that, then retry.",
    );
  }
}

function errorCode(error: unknown): string | null {
  const code = (error as { body?: { code?: unknown } } | null)?.body?.code;
  return typeof code === "string" ? code : null;
}
