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
// one. The owner retries by hand (retry_failed arrives in M2).

import { deliveries, posts } from "@schema";
import { and, asc, eq, lt, lte, sql } from "void/db";
import { adapterFor } from "../adapters/index.ts";
import {
  NETWORK_NAMES,
  PublishError,
  type Network,
  type PublishResult,
} from "../adapters/types.ts";
import type { Database } from "../database.ts";
import { UserFacingError } from "../errors.ts";
import { markCredentialsRejected, readCredentials } from "./connections.ts";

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
  const rows = await database
    .select({ id: deliveries.id })
    .from(deliveries)
    .where(and(eq(deliveries.status, "pending"), lte(deliveries.scheduledAt, now.toISOString())))
    .orderBy(asc(deliveries.scheduledAt))
    .limit(limit);
  return rows.map((row) => row.id);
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
 * Sends one delivery: claim it, publish it, record the result. This is the one
 * function the cron dispatcher calls, and the one a queue consumer will call in v2.
 * Returns "skipped" when another run had already claimed the delivery.
 */
export async function dispatchDelivery(
  database: Database,
  id: string,
  credentialsKey: string,
  now = new Date(),
): Promise<DispatchOutcome> {
  if (!(await claimDelivery(database, id, now))) return "skipped";

  const [row] = await database
    .select({
      network: deliveries.network,
      text: posts.body,
      bodyOverride: deliveries.bodyOverride,
    })
    .from(deliveries)
    .innerJoin(posts, eq(posts.id, deliveries.postId))
    .where(eq(deliveries.id, id));
  if (!row) throw new Error(`Delivery ${id} disappeared after it was claimed.`);
  const network = row.network as Network;

  let result: PublishResult;
  try {
    result = await publish(database, network, row.bodyOverride ?? row.text, credentialsKey);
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
  database: Database,
  network: Network,
  text: string,
  credentialsKey: string,
): Promise<PublishResult> {
  const adapter = adapterFor(network);
  if (!adapter) {
    throw new UserFacingError(`${NETWORK_NAMES[network]} is not available in this version.`);
  }
  const credentials = await readCredentials(database, network, credentialsKey);
  return adapter.publish({ text, media: [] }, credentials);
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
