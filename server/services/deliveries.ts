// Sending deliveries. This is the state machine from SPEC section 9:
//
//   pending --claim--> sending --ok--> sent
//                         |
//                         +--error--> failed
//
// Every change of status is one conditional UPDATE that names the status it expects
// to find. If two dispatcher runs overlap, only one of them can move a row out of
// "pending", so a post is never sent twice.
//
// Nothing here retries. After an error or a timeout we cannot know whether the
// network published the post, and a duplicate public post is worse than a missed
// one. The owner retries by hand with retryFailed.

import { deliveries, posts } from "@schema";
import { and, asc, eq, lt, lte, sql } from "void/db";
import { adapterFor } from "../adapters/index.ts";
import {
  NETWORK_NAMES,
  PublishError,
  type Network,
  type PublishJob,
  type PublishResult,
} from "../adapters/types.ts";
import type { Database } from "../database.ts";
import { UserFacingError } from "../errors.ts";
import { markCredentialsRejected, readCredentials } from "./connections.ts";
import { mediaForPublishing, parseMediaIds, type MediaStore } from "./media.ts";

/** A delivery still "sending" after this long is assumed to have died mid-send. */
export const STUCK_AFTER_MS = 10 * 60 * 1000;

export const STUCK_MESSAGE =
  "Sending stopped part way. The post may or may not have been published; check the network before retrying.";

/** Ids of pending deliveries whose time has come, oldest first. */
export async function findDueDeliveryIds(
  database: Database,
  limit: number,
  now = new Date(),
): Promise<string[]> {
  return (await findDueDeliveries(database, limit, now)).map((due) => due.id);
}

/** Pending deliveries whose time has come, oldest first, with their image count. */
export async function findDueDeliveries(
  database: Database,
  limit: number,
  now = new Date(),
): Promise<{ id: string; images: number }[]> {
  const rows = await database
    .select({ id: deliveries.id, mediaIds: posts.mediaIds })
    .from(deliveries)
    .innerJoin(posts, eq(posts.id, deliveries.postId))
    .where(and(eq(deliveries.status, "pending"), lte(deliveries.scheduledAt, now.toISOString())))
    .orderBy(asc(deliveries.scheduledAt))
    .limit(limit);
  return rows.map((row) => ({ id: row.id, images: parseMediaIds(row.mediaIds).length }));
}

/**
 * About how many outbound requests sending one delivery makes: two for the post
 * (Bluesky's sign-in and the post; X and Mastodon need one, plus a possible token
 * refresh), and two per image (the upload, and X's alt text request or a processing
 * check). The dispatcher uses it to stay under the Workers free plan's limit on
 * requests per run. A Mastodon or X upload that needs several processing checks can
 * go over the estimate; that is rare for still images.
 */
export function estimateRequests(images: number): number {
  return 2 + 2 * images;
}

/**
 * Moves one delivery from "pending" to "sending". Returns true only for the caller
 * that made the change; a second caller finds no pending row and gets false.
 */
export async function claimDelivery(
  database: Database,
  id: string,
  now = new Date(),
): Promise<boolean> {
  const timestamp = now.toISOString();
  const claimed = await database
    .update(deliveries)
    .set({
      status: "sending",
      claimedAt: timestamp,
      updatedAt: timestamp,
      attempts: sql`${deliveries.attempts} + 1`,
    })
    .where(and(eq(deliveries.id, id), eq(deliveries.status, "pending")))
    .returning({ id: deliveries.id });
  return claimed.length === 1;
}

export type DispatchOutcome = "sent" | "failed" | "skipped";

/**
 * Where the dispatcher gets each network's credentials. Bluesky and Mastodon come
 * from the encrypted `connections` row; X comes from Better Auth, which only exists
 * inside a request, so the caller supplies a function for it.
 */
export interface CredentialSource {
  /**
   * Credentials for `network`. Throws CredentialsBusyError to leave the delivery
   * pending for the next run; any other error fails the delivery.
   */
  read(network: Network): Promise<unknown>;
}

/** The credentials are temporarily unavailable (for example, X is mid-refresh). */
export class CredentialsBusyError extends Error {
  override name = "CredentialsBusyError";
}

export function credentialSource(
  database: Database,
  credentialsKey: string,
  xAccessToken: (() => Promise<string>) | null = null,
): CredentialSource {
  return {
    async read(network) {
      if (network === "x") {
        if (!xAccessToken) throw new UserFacingError("X is not set up on this Postarella.");
        return { accessToken: await xAccessToken() };
      }
      return readCredentials(database, network, credentialsKey);
    },
  };
}

/**
 * Sends one delivery: read credentials, claim it, publish it, record the result.
 * This is the one function the dispatcher calls, and the one a queue consumer will
 * call in v2. Returns "skipped" when another run had already claimed the delivery,
 * or when its credentials are busy (it stays pending for the next run).
 *
 * Credentials are read before the claim, so a busy X refresh does not fail the
 * delivery. Other credential errors fail it after the claim, as before.
 */
export async function dispatchDelivery(
  database: Database,
  store: MediaStore,
  id: string,
  source: CredentialSource,
  now = new Date(),
): Promise<DispatchOutcome> {
  const [row] = await database
    .select({
      network: deliveries.network,
      text: posts.body,
      bodyOverride: deliveries.bodyOverride,
      mediaIds: posts.mediaIds,
    })
    .from(deliveries)
    .innerJoin(posts, eq(posts.id, deliveries.postId))
    .where(eq(deliveries.id, id));
  if (!row) return "skipped";
  const network = row.network as Network;

  let credentials: unknown = null;
  let credentialsError: unknown = null;
  try {
    credentials = await source.read(network);
  } catch (error) {
    if (error instanceof CredentialsBusyError) return "skipped";
    credentialsError = error;
  }

  if (!(await claimDelivery(database, id, now))) return "skipped";

  if (credentialsError) {
    await recordFailed(database, id, failureMessage(credentialsError));
    return "failed";
  }

  let result: PublishResult;
  try {
    const media = await mediaForPublishing(database, store, parseMediaIds(row.mediaIds));
    result = await publish(
      { text: row.bodyOverride ?? row.text, media, idempotencyKey: id },
      network,
      credentials,
    );
  } catch (error) {
    if (error instanceof PublishError && error.credentialsRejected) {
      await markCredentialsRejected(database, network);
    }
    await recordFailed(database, id, failureMessage(error));
    return "failed";
  }

  // Outside the try on purpose: the post is live at this point. If saving the result
  // fails, the row stays "sending" and the stuck sweep later marks it as "may or may
  // not have been published", which is the truth. It must not be marked plainly failed.
  await recordSent(database, id, result.remoteId, result.url);
  return "sent";
}

async function publish(
  job: PublishJob,
  network: Network,
  credentials: unknown,
): Promise<PublishResult> {
  const adapter = adapterFor(network);
  if (!adapter) {
    throw new UserFacingError(`${NETWORK_NAMES[network]} is not available in this version.`);
  }
  // The delivery id doubles as the idempotency key (see dispatchDelivery). A retry of
  // the same delivery sends the same key, so if the first attempt did reach Mastodon
  // (within its one-hour window) Mastodon returns that status instead of posting it
  // twice.
  return adapter.publish(job, credentials);
}

/**
 * Marks deliveries stuck in "sending" as failed (SPEC section 9). It never sends
 * them again: the first attempt may have reached the network.
 */
export async function failStuckDeliveries(database: Database, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - STUCK_AFTER_MS).toISOString();
  const failed = await database
    .update(deliveries)
    .set({ status: "failed", error: STUCK_MESSAGE, updatedAt: now.toISOString() })
    .where(and(eq(deliveries.status, "sending"), lt(deliveries.claimedAt, cutoff)))
    .returning({ id: deliveries.id });
  return failed.length;
}

async function recordSent(database: Database, id: string, remoteId: string, remoteUrl: string) {
  await database
    .update(deliveries)
    .set({ status: "sent", remoteId, remoteUrl, error: null, updatedAt: new Date().toISOString() })
    .where(and(eq(deliveries.id, id), eq(deliveries.status, "sending")));
}

async function recordFailed(database: Database, id: string, message: string) {
  await database
    .update(deliveries)
    .set({ status: "failed", error: message, updatedAt: new Date().toISOString() })
    .where(and(eq(deliveries.id, id), eq(deliveries.status, "sending")));
}

/** Only messages written for people are stored; anything else gets a generic one. */
function failureMessage(error: unknown): string {
  if (error instanceof PublishError || error instanceof UserFacingError) return error.message;
  // Logged for the operator (`void project logs`); not stored, since an unexpected
  // error's text may include details that should not reach a tool result.
  console.error("Unexpected error while sending a delivery:", error);
  return "Sending failed because of an unexpected error. Check the network before retrying.";
}

/**
 * Cancels the post's deliveries that have not started (pending to canceled).
 * Deliveries already sending or finished are left alone. Returns how many changed.
 */
export async function cancelPost(
  database: Database,
  postId: string,
  now = new Date(),
): Promise<number> {
  await requirePost(database, postId);
  const canceled = await database
    .update(deliveries)
    .set({ status: "canceled", updatedAt: now.toISOString() })
    .where(and(eq(deliveries.postId, postId), eq(deliveries.status, "pending")))
    .returning({ id: deliveries.id });
  return canceled.length;
}

/**
 * Moves the post's failed deliveries back to pending so the next dispatcher run
 * sends them (failed to pending, SPEC section 9). Pass `network` to retry only one.
 * Sent, pending and canceled deliveries are never touched. Returns how many changed.
 *
 * A delivery that failed with STUCK_MESSAGE may already be live. Retrying it is the
 * owner's call; the tool and dashboard say so.
 */
export async function retryFailed(
  database: Database,
  postId: string,
  network: Network | null = null,
  now = new Date(),
): Promise<number> {
  await requirePost(database, postId);
  const timestamp = now.toISOString();
  const conditions = [eq(deliveries.postId, postId), eq(deliveries.status, "failed")];
  if (network) conditions.push(eq(deliveries.network, network));

  const retried = await database
    .update(deliveries)
    .set({
      status: "pending",
      scheduledAt: timestamp,
      error: null,
      claimedAt: null,
      updatedAt: timestamp,
    })
    .where(and(...conditions))
    .returning({ id: deliveries.id });
  return retried.length;
}

async function requirePost(database: Database, postId: string): Promise<void> {
  const [post] = await database.select({ id: posts.id }).from(posts).where(eq(posts.id, postId));
  if (!post) throw new UserFacingError(`No post has the id ${postId}.`);
}
