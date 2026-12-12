// SPDX-License-Identifier: AGPL-3.0-or-later
// Finds the owner's linked X account in Better Auth's `account` table. Kept apart
// from x-connection.ts, which auth.ts imports (see the note there).

import { accountTable } from "@auth-schema";
import { eq } from "void/db";
import type { Database } from "../database.ts";
import { X_PROVIDER_ID } from "./x-connection.ts";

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
