// SPDX-License-Identifier: AGPL-3.0-or-later
// refreshLock: a Better Auth plugin that lets only one request at a time refresh a
// linked account's OAuth tokens.
//
// Why: some providers (X, Atlassian, Laravel Passport) issue single-use refresh
// tokens. Better Auth's `getAccessToken` and `refreshToken` do not stop two requests
// from refreshing the same account at once, so the second one spends a token the
// first already used, and the connection breaks until the user links it again.
// Upstream issue: https://github.com/better-auth/better-auth/issues/11561 (open).
//
// How: before `/get-access-token` or `/refresh-token` runs for an account, the plugin
// claims a lock stored on the account row with Better Auth's `incrementOne`, which
// the adapter documents as its race-safe guarded update. Whoever claims it runs the
// endpoint; anyone else gets a `REFRESH_IN_PROGRESS` error and can try again later.
// The lock is released after the endpoint finishes, and also expires on its own, so a
// crashed request cannot hold it forever.
//
// `/get-access-token` only takes the lock when the stored access token is close to
// expiry, because that is the only time Better Auth refreshes.
//
// Known gap (from the upstream issue): if the user links the same provider account
// again while a refresh is running, the refresh may spend the new grant's token.
//
// This file imports only from Better Auth, so it can be moved into its own package
// or offered upstream unchanged.

import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

export interface RefreshLockOptions {
  /** How long a claimed lock lasts if it is never released. Default 30 seconds. */
  lockMs?: number;
  /**
   * `/get-access-token` takes the lock when the access token expires within this
   * time. Must be larger than Better Auth's own 5-second refresh margin. Default 30
   * seconds.
   */
  expiryMarginMs?: number;
}

const LOCKED_PATHS = new Set(["/get-access-token", "/refresh-token"]);

export const REFRESH_IN_PROGRESS = "REFRESH_IN_PROGRESS";

const CLAIM_KEY = "refreshLockClaim";

interface LockClaim {
  accountId: string;
  generation: number;
}

interface AccountRow {
  id: string;
  accessTokenExpiresAt?: Date | string | null;
  refreshLockedUntil?: number | null;
  refreshLockGeneration?: number | null;
}

export function refreshLock(options: RefreshLockOptions = {}) {
  const lockMs = options.lockMs ?? 30_000;
  const expiryMarginMs = options.expiryMarginMs ?? 30_000;

  return {
    id: "refresh-lock",
    schema: {
      account: {
        fields: {
          // Epoch milliseconds until which the lock is held. 0 means free.
          refreshLockedUntil: { type: "number", required: false, defaultValue: 0 },
          // Increases by one on every claim.
          refreshLockGeneration: { type: "number", required: false, defaultValue: 0 },
        },
      },
    },
    hooks: {
      before: [
        {
          matcher: (context) => LOCKED_PATHS.has(context.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const accountId = accountIdFrom(ctx.body);
            // Calls that pick the account by cookie are left alone: there is no
            // account id to lock on before the endpoint resolves it.
            if (!accountId) return;

            const account = await ctx.context.adapter.findOne<AccountRow>({
              model: "account",
              where: [{ field: "id", value: accountId }],
            });
            if (!account) return; // The endpoint reports the missing account itself.

            const now = Date.now();
            if (ctx.path === "/get-access-token" && !expiresWithin(account, now, expiryMarginMs)) {
              return; // No refresh will happen, so no lock is needed.
            }

            // Rows that existed before this plugin have NULL lock fields, and in SQL
            // `NULL < now` is never true and `NULL + 1` stays NULL. Set them to 0 once.
            if (account.refreshLockedUntil == null || account.refreshLockGeneration == null) {
              await ctx.context.adapter.updateMany({
                model: "account",
                where: [
                  { field: "id", value: accountId },
                  { field: "refreshLockedUntil", value: null },
                ],
                update: { refreshLockedUntil: 0, refreshLockGeneration: 0 },
              });
            }

            const claimed = await ctx.context.adapter.incrementOne<AccountRow>({
              model: "account",
              where: [
                { field: "id", value: accountId },
                { field: "refreshLockedUntil", operator: "lt", value: now },
              ],
              increment: { refreshLockGeneration: 1 },
              set: { refreshLockedUntil: now + lockMs },
            });
            if (!claimed) {
              throw new APIError("CONFLICT", {
                message: "Another request is refreshing this account's tokens. Try again shortly.",
                code: REFRESH_IN_PROGRESS,
              });
            }
            // Better Auth merges a returned `context` into the request's context,
            // which the after-hook receives, so the claim travels with this request.
            const claim: LockClaim = {
              accountId,
              generation: claimed.refreshLockGeneration ?? 0,
            };
            return { context: { [CLAIM_KEY]: claim } };
          }),
        },
      ],
      after: [
        {
          matcher: (context) => LOCKED_PATHS.has(context.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const claim = (ctx as unknown as Record<string, LockClaim | undefined>)[CLAIM_KEY];
            if (!claim) return; // This request did not take the lock.
            // Matching the generation means a lock that expired and was claimed by
            // someone else is never released by mistake.
            await ctx.context.adapter.updateMany({
              model: "account",
              where: [
                { field: "id", value: claim.accountId },
                { field: "refreshLockGeneration", value: claim.generation },
              ],
              update: { refreshLockedUntil: 0 },
            });
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}

function accountIdFrom(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const accountId = (body as { accountId?: unknown }).accountId;
  return typeof accountId === "string" && accountId !== "" ? accountId : null;
}

function expiresWithin(account: AccountRow, now: number, marginMs: number): boolean {
  // No expiry stored: Better Auth will not refresh either.
  if (!account.accessTokenExpiresAt) return false;
  return new Date(account.accessTokenExpiresAt).getTime() - now < marginMs;
}
