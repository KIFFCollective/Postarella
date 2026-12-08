// Posts and their deliveries: scheduling a post, the queue, and one post's status.
//
// A post ("wheel") is written once. Each network it goes to gets its own delivery
// row ("slice"), so one network failing never holds back another.

import { deliveries, posts } from "@schema";
import { asc, desc, eq, inArray } from "void/db";
import { z } from "zod";
import { adapterFor } from "../adapters/index.ts";
import { NETWORK_NAMES, NETWORKS, type Network } from "../adapters/types.ts";
import type { Database } from "../database.ts";
import { UserFacingError } from "../errors.ts";
import { newId } from "../ids.ts";
import { checkMedia, checkText, hasXLink, MAX_IMAGES_PER_POST } from "../limits.ts";
import { isConnected, readMastodonLimits } from "./connections.ts";
import { findExistingMedia, findMedia, parseMediaIds, type MediaView } from "./media.ts";

// A scheduled time a little in the past is still accepted (the request may have
// taken a moment); it simply goes out on the next dispatcher run.
const PAST_TOLERANCE_MS = 5 * 60 * 1000;

export const schedulePostInput = z.object({
  text: z.string().describe("The post text."),
  networks: z
    .array(z.enum(NETWORKS))
    .min(1)
    .describe(
      "Networks to post to. Bluesky, Discord, Mastodon and X are available in this version. " +
        "X charges per post, and about 13 times more for a post with a link.",
    ),
  text_overrides: z
    .object({
      bluesky: z.string().optional(),
      discord: z.string().optional(),
      mastodon: z.string().optional(),
      x: z.string().optional(),
      youtube: z.string().optional(),
    })
    .optional()
    .describe(
      "Different text for some networks, for example a longer version for Mastodon. " +
        "Networks without an entry get `text`.",
    ),
  scheduled_at: z.iso
    // `offset: true` accepts "Z" or "+01:00" and still refuses a time with neither,
    // so a time can never be read in the wrong timezone (SPEC section 8).
    .datetime({ offset: true })
    .optional()
    .describe(
      "When to post, as ISO 8601 with a timezone offset, for example 2026-12-03T18:30:00+01:00. " +
        "Leave out to post on the next dispatcher run (within about a minute).",
    ),
  media_ids: z
    .array(z.string())
    .max(MAX_IMAGES_PER_POST)
    .optional()
    .describe(
      `Images to attach, as ids from upload_media, in display order (at most ${MAX_IMAGES_PER_POST}). ` +
        "Every network gets the same images, each with its stored alt text.",
    ),
});
export type SchedulePostInput = z.infer<typeof schedulePostInput>;

export interface DeliveryView {
  id: string;
  postId: string;
  network: Network;
  /** Text used for this network instead of the post text, or null. */
  textOverride: string | null;
  status: string;
  scheduledAt: string;
  remoteUrl: string | null;
  error: string | null;
  updatedAt: string;
}

export interface QueueItem extends DeliveryView {
  /** The start of the post text, for lists. */
  preview: string;
}

export interface PostView {
  id: string;
  text: string;
  /** Attached images in display order. */
  media: MediaView[];
  createdAt: string;
  deliveries: DeliveryView[];
}

/** Prices from docs.x.com/x-api/getting-started/pricing, checked 2026-12-03. */
export const X_COST_WARNING =
  "The X post contains a link. X charges about $0.20 for a post with a link, instead of $0.015.";

/** "Media Metadata" is $0.005 per request on the same page, checked 2026-12-07. */
export const X_ALT_TEXT_COST_WARNING =
  "X charges about $0.005 for each image's alt text, on top of the post itself.";

/**
 * Warnings to show before or after scheduling. They never block a post. Today the
 * only one is X's higher price for posts with a link (SPEC section 11).
 */
export function costWarnings(
  input: Pick<SchedulePostInput, "text" | "networks" | "text_overrides">,
  media: Pick<MediaView, "altText">[] = [],
): string[] {
  if (!input.networks.includes("x")) return [];
  const warnings: string[] = [];
  const xText = input.text_overrides?.x ?? input.text;
  if (hasXLink(xText)) warnings.push(X_COST_WARNING);
  if (media.some((item) => item.altText !== "")) warnings.push(X_ALT_TEXT_COST_WARNING);
  return warnings;
}

/**
 * Creates a post and one pending delivery per network. Returns the new post and any
 * cost warnings, so Claude can pass them on.
 */
export async function schedulePost(
  database: Database,
  input: SchedulePostInput,
  now = new Date(),
): Promise<PostView & { warnings: string[] }> {
  const networks = [...new Set(input.networks)];
  const scheduledAt = resolveScheduledAt(input.scheduled_at, now);

  const overrides = input.text_overrides ?? {};
  for (const network of Object.keys(overrides) as Network[]) {
    if (!networks.includes(network)) {
      throw new UserFacingError(
        `There is text for ${NETWORK_NAMES[network]}, but ${NETWORK_NAMES[network]} is not in the list of networks.`,
      );
    }
  }

  // Check every network before writing anything, so a post is never half created.
  const media = await findMedia(database, input.media_ids ?? []);
  const mastodonLimits = networks.includes("mastodon") ? await readMastodonLimits(database) : null;
  for (const network of networks) {
    await checkNetworkCanPost(database, network);
    const text = overrides[network] ?? input.text;
    const problem =
      checkText(network, text, mastodonLimits, media.length > 0) ??
      checkMedia(network, media, mastodonLimits);
    if (problem) throw new UserFacingError(problem);
  }

  const postId = newId();
  const createdAt = now.toISOString();
  const deliveryRows = networks.map((network) => ({
    id: newId(),
    postId,
    network,
    bodyOverride: overrides[network] ?? null,
    scheduledAt,
    status: "pending",
    updatedAt: createdAt,
  }));

  // A D1 batch runs as one transaction: the post and its deliveries appear together.
  await database.batch([
    database.insert(posts).values({
      id: postId,
      body: input.text,
      mediaIds: JSON.stringify(media.map((item) => item.id)),
      createdAt,
    }),
    database.insert(deliveries).values(deliveryRows),
  ]);

  const post = await getPost(database, postId);
  if (!post) throw new Error(`Post ${postId} was not found right after it was created.`);
  return { ...post, warnings: costWarnings(input, media) };
}

/** Upcoming deliveries (soonest first) and the most recent finished ones. */
export async function listQueue(
  database: Database,
  options: { recentLimit?: number } = {},
): Promise<{ upcoming: QueueItem[]; recent: QueueItem[] }> {
  const columns = {
    ...deliveryColumns(),
    body: posts.body,
  };

  const upcoming = await database
    .select(columns)
    .from(deliveries)
    .innerJoin(posts, eq(posts.id, deliveries.postId))
    .where(inArray(deliveries.status, ["pending", "sending"]))
    .orderBy(asc(deliveries.scheduledAt));

  const recent = await database
    .select(columns)
    .from(deliveries)
    .innerJoin(posts, eq(posts.id, deliveries.postId))
    .where(inArray(deliveries.status, ["sent", "failed", "canceled"]))
    .orderBy(desc(deliveries.updatedAt))
    .limit(options.recentLimit ?? 20);

  return { upcoming: upcoming.map(toQueueItem), recent: recent.map(toQueueItem) };
}

/** One post with the status of each network, or null if there is no such post. */
export async function getPost(database: Database, postId: string): Promise<PostView | null> {
  const [post] = await database.select().from(posts).where(eq(posts.id, postId));
  if (!post) return null;

  const rows = await database
    .select(deliveryColumns())
    .from(deliveries)
    .where(eq(deliveries.postId, postId))
    .orderBy(asc(deliveries.network));

  return {
    id: post.id,
    text: post.body,
    // An image deleted after the post was sent is left out rather than failing.
    media: await findExistingMedia(database, parseMediaIds(post.mediaIds)),
    createdAt: post.createdAt,
    deliveries: rows.map(toDeliveryView),
  };
}

function resolveScheduledAt(requested: string | undefined, now: Date): string {
  if (requested === undefined) return now.toISOString();

  const time = new Date(requested);
  if (time.getTime() < now.getTime() - PAST_TOLERANCE_MS) {
    throw new UserFacingError(`The scheduled time ${requested} is in the past.`);
  }
  // Stored in one format (UTC, from toISOString) so times compare correctly as text.
  return time.toISOString();
}

async function checkNetworkCanPost(database: Database, network: Network): Promise<void> {
  const name = NETWORK_NAMES[network];
  if (!adapterFor(network)) {
    throw new UserFacingError(`${name} is not available in this version of Postarella yet.`);
  }
  if (!(await isConnected(database, network))) {
    throw new UserFacingError(
      `${name} is not connected. Connect it on the Connections page first.`,
    );
  }
}

function deliveryColumns() {
  return {
    id: deliveries.id,
    postId: deliveries.postId,
    network: deliveries.network,
    textOverride: deliveries.bodyOverride,
    status: deliveries.status,
    scheduledAt: deliveries.scheduledAt,
    remoteUrl: deliveries.remoteUrl,
    error: deliveries.error,
    updatedAt: deliveries.updatedAt,
  };
}

function toDeliveryView(row: DeliveryRow): DeliveryView {
  return { ...row, network: row.network as Network };
}

type DeliveryRow = Omit<DeliveryView, "network"> & { network: string };

function toQueueItem(row: DeliveryRow & { body: string }): QueueItem {
  const { body, ...delivery } = row;
  return { ...toDeliveryView(delivery), preview: previewOf(body) };
}

function previewOf(text: string): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > 80 ? `${oneLine.slice(0, 79)}…` : oneLine;
}
