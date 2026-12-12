// SPDX-License-Identifier: AGPL-3.0-or-later
// Single-owner rule: the first account created becomes the owner, and after that
// nobody else can create an account by any route (email sign-up or social sign-in).
//
// TRADEOFF (simplicity vs correctness): this is a "count, then insert" check, not an
// atomic one. Two sign-ups racing in the same instant on a brand new deploy could both
// see zero users. The window exists only before the owner account exists, and the
// owner creates it by hand right after deploying. Closing it fully would need a
// database constraint that Better Auth's user table does not have. Flagged in
// docs/DECISIONS.md.

import { APIError } from "better-auth/api";

export const OWNER_EXISTS_MESSAGE = "This Postarella already has an owner. Sign-up is closed.";

/** True once the owner account exists. Used by the sign-in page to pick its form. */
export async function ownerExists(countUsers: () => Promise<number>): Promise<boolean> {
  return (await countUsers()) > 0;
}

/** Throws when an owner already exists, so the account is never created. */
export async function assertNoOwnerYet(countUsers: () => Promise<number>): Promise<void> {
  const existingUsers = await countUsers();
  if (existingUsers > 0) {
    throw new APIError("FORBIDDEN", { message: OWNER_EXISTS_MESSAGE });
  }
}
