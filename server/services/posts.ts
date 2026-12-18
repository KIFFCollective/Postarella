// SPDX-License-Identifier: AGPL-3.0-or-later
// Posts and their deliveries: scheduling a post, the queue, and one post's status.
//
// A post is written once. Each network it goes to gets its own delivery
// row, so one network failing never holds back another.
//
// A post can be a thread: part 1 is the post itself, and each later part replies to
// the part before it. Every part gets one delivery per network, and the dispatcher
// sends a network's part k+1 only after its part k is sent (services/deliveries.ts).

import { deliveries, postParts, posts } from "@schema";
import { and, asc, desc, eq, inArray, sql } from "void/db";
import { z } from "zod";
import { adapterFor } from "../adapters/index.ts";
import { NETWORK_NAMES, NETWORKS, type Network } from "../adapters/types.ts";
import type { Database } from "../database.ts";
import { OverrideTextError, UserFacingError } from "../errors.ts";
import { newId } from "../ids.ts";
import { checkMedia, checkText, hasXLink, MAX_IMAGES_PER_POST } from "../limits.ts";
import { isConnected, readMastodonLimits } from "./connections.ts";
import { findExistingMedia, findMedia, parseMediaIds, type MediaView } from "./media.ts";

// A scheduled time a little in the past is still accepted (the request may have
// taken a moment); it simply goes out on the next dispatcher run.
const PAST_TOLERANCE_MS = 5 * 60 * 1000;

/** A thread has at most this many parts, the post itself included. */
const MAX_PARTS = 10;

const textOverrides = z
  .object({
    bluesky: z.string().optional(),
    discord: z.string().optional(),
    mastodon: z.string().optional(),
    x: z.string().optional(),
    // Reserved for YouTube (roadmap M8). YouTube is not available yet, so a post that
    // names it is refused before any override is read.
    youtube: z.string().optional(),
  })
  .optional();

const mediaIdsInput = z.array(z.string()).max(MAX_IMAGES_PER_POST).optional();

export const schedulePostInput = z.object({
  text: z.string().describe("The post text."),
  networks: z
    .array(z.enum(NETWORKS))
    .min(1)
    .describe(
      "Networks to post to. Bluesky, Discord, Mastodon and X are available in this version. " +
        "X charges per post, and about 13 times more for a post with a link.",
    ),
  text_overrides: textOverrides.describe(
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
  media_ids: mediaIdsInput.describe(
    `Images to attach, as ids from upload_media, in display order (at most ${MAX_IMAGES_PER_POST}). ` +
      "Every network gets the same images, each with its stored alt text.",
  ),
  replies: z
    .array(
      z.object({
        text: z.string().describe("This reply's text."),
        text_overrides: textOverrides.describe("Different text for some networks."),
        media_ids: mediaIdsInput.describe("Images for this reply, as ids from upload_media."),
      }),
    )
    .max(MAX_PARTS - 1)
    .optional()
    .describe(
      "Makes the post a thread: later posts, in order, each a reply to the one before " +
        "(for example the link in a reply rather than the first post). Each network gets " +
        "a reply only after the post above it was sent there. Bluesky, Discord, " +
        "Mastodon and X take threads; Discord posts them as consecutive messages.",
    ),
});
type SchedulePostInput = z.infer<typeof schedulePostInput>;

interface DeliveryView {
  id: string;
  postId: string;
  network: Network;
  /** Which part of the thread this delivery sends: 1 for the post itself. */
  part: number;
  /**
   * For a later part that cannot go yet: the earliest part on the same network that
   * is not sent (it may be pending, failed or canceled). Null otherwise.
   */
  waitingForPart: number | null;
  /** Text used for this network instead of the post text, or null. */
  textOverride: string | null;
  status: string;
  scheduledAt: string;
  remoteUrl: string | null;
  error: string | null;
  updatedAt: string;
}

interface QueueItem extends DeliveryView {
  /** The start of the post text, for lists. */
  preview: string;
}

interface PostView {
  id: string;
  text: string;
  /** Attached images in display order. */
  media: MediaView[];
  /** The later parts of a thread, in order. Empty for a single post. */
  replies: PartView[];
  createdAt: string;
  deliveries: DeliveryView[];
}

/** One later part of a thread. */
interface PartView {
  part: number;
  text: string;
  media: MediaView[];
}

/** Prices from docs.x.com/x-api/getting-started/pricing, checked 2026-12-03. */
export const X_COST_WARNING =
  "The X post contains a link. X charges about $0.20 for a post with a link, instead of $0.015.";

/** "Media Metadata" is $0.005 per request on the same page, checked 2026-12-07. */
const X_ALT_TEXT_COST_WARNING =
  "X charges about $0.005 for each image's alt text, on top of the post itself.";

/**
 * Warnings to show before or after scheduling. They never block a post. Today the
 * only one is X's higher price for posts with a link (SPEC section 11).
 */
export function costWarnings(
  input: Pick<SchedulePostInput, "text" | "networks" | "text_overrides" | "replies">,
  media: Pick<MediaView, "altText">[] = [],
): string[] {
  if (!input.networks.includes("x")) return [];
  const warnings: string[] = [];
  const xTexts = partsOf(input).map((part) => part.text_overrides?.x ?? part.text);
  if (xTexts.some(hasXLink)) warnings.push(X_COST_WARNING);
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

  const parts = partsOf(input);
  const threaded = parts.length > 1;

  // Check every part on every network before writing anything, so a post is never
  // half created.
  const partMedia: MediaView[][] = [];
  for (const part of parts) {
    checkOverridesMatch(part.text_overrides ?? {}, networks);
    partMedia.push(await findMedia(database, part.media_ids ?? []));
  }
  const mastodonLimits = networks.includes("mastodon") ? await readMastodonLimits(database) : null;
  for (const network of networks) {
    await checkNetworkCanPost(database, network, threaded);
  }
  // The post's own per-network text is checked first and for every network, so all of
  // those problems are reported together. Anything else stops at the first problem.
  const overrideProblems: Partial<Record<Network, string>> = {};
  for (const network of networks) {
    const text = input.text_overrides?.[network];
    if (text === undefined) continue;
    const problem = checkText(network, text, mastodonLimits, partMedia[0]!.length > 0);
    if (problem) overrideProblems[network] = threaded ? `Part 1: ${problem}` : problem;
  }
  if (Object.keys(overrideProblems).length > 0) throw new OverrideTextError(overrideProblems);

  for (const network of networks) {
    for (const [index, part] of parts.entries()) {
      const media = partMedia[index]!;
      const text = part.text_overrides?.[network] ?? part.text;
      const problem =
        checkText(network, text, mastodonLimits, media.length > 0) ??
        checkMedia(network, media, mastodonLimits);
      if (problem) throw new UserFacingError(threaded ? `Part ${index + 1}: ${problem}` : problem);
    }
  }

  const postId = newId();
  const createdAt = now.toISOString();
  const mediaIdsOf = (index: number) => JSON.stringify(partMedia[index]!.map((item) => item.id));
  // Every part on every network shares the scheduled time. Later parts simply wait
  // for the part before them.
  const deliveryRows = parts.flatMap((part, index) =>
    networks.map((network) => ({
      id: newId(),
      postId,
      network,
      part: index + 1,
      bodyOverride: part.text_overrides?.[network] ?? null,
      scheduledAt,
      status: "pending",
      updatedAt: createdAt,
    })),
  );
  const partRows = parts.slice(1).map((part, offset) => ({
    postId,
    part: offset + 2,
    body: part.text,
    mediaIds: mediaIdsOf(offset + 1),
  }));

  // A D1 batch runs as one transaction: the post, its parts and its deliveries
  // appear together.
  const insertPost = database.insert(posts).values({
    id: postId,
    body: input.text,
    mediaIds: mediaIdsOf(0),
    createdAt,
  });
  const insertDeliveries = database.insert(deliveries).values(deliveryRows);
  if (partRows.length > 0) {
    await database.batch([
      insertPost,
      database.insert(postParts).values(partRows),
      insertDeliveries,
    ]);
  } else {
    await database.batch([insertPost, insertDeliveries]);
  }

  const post = await getPost(database, postId);
  if (!post) throw new Error(`Post ${postId} was not found right after it was created.`);
  return { ...post, warnings: costWarnings(input, partMedia.flat()) };
}

type PartInput = Pick<SchedulePostInput, "text" | "text_overrides" | "media_ids">;

/** The post itself followed by its replies: every part of the thread, in order. */
function partsOf(input: PartInput & Pick<SchedulePostInput, "replies">): PartInput[] {
  return [input, ...(input.replies ?? [])];
}

function checkOverridesMatch(overrides: Partial<Record<Network, string>>, networks: Network[]) {
  for (const network of Object.keys(overrides) as Network[]) {
    if (!networks.includes(network)) {
      throw new UserFacingError(
        `There is text for ${NETWORK_NAMES[network]}, but ${NETWORK_NAMES[network]} is not in the list of networks.`,
      );
    }
  }
}

/** Upcoming deliveries (soonest first) and the most recent finished ones. */
export async function listQueue(
  database: Database,
  options: { recentLimit?: number } = {},
): Promise<{ upcoming: QueueItem[]; recent: QueueItem[] }> {
  const columns = {
    ...deliveryColumns(),
    // A later part's own text, or the post's text for part 1.
    body: sql<string>`coalesce(${postParts.body}, ${posts.body})`,
  };

  const upcoming = await database
    .select(columns)
    .from(deliveries)
    .innerJoin(posts, eq(posts.id, deliveries.postId))
    .leftJoin(postParts, partOfDelivery())
    .where(inArray(deliveries.status, ["pending", "sending"]))
    .orderBy(asc(deliveries.scheduledAt));

  const recent = await database
    .select(columns)
    .from(deliveries)
    .innerJoin(posts, eq(posts.id, deliveries.postId))
    .leftJoin(postParts, partOfDelivery())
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
    .orderBy(asc(deliveries.part), asc(deliveries.network));

  const partRows = await database
    .select()
    .from(postParts)
    .where(eq(postParts.postId, postId))
    .orderBy(asc(postParts.part));
  const replies: PartView[] = [];
  for (const row of partRows) {
    replies.push({
      part: row.part,
      text: row.body,
      media: await findExistingMedia(database, parseMediaIds(row.mediaIds)),
    });
  }

  return {
    id: post.id,
    text: post.body,
    // An image deleted after the post was sent is left out rather than failing.
    media: await findExistingMedia(database, parseMediaIds(post.mediaIds)),
    replies,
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

async function checkNetworkCanPost(
  database: Database,
  network: Network,
  threaded: boolean,
): Promise<void> {
  const name = NETWORK_NAMES[network];
  const adapter = adapterFor(network);
  if (!adapter) {
    throw new UserFacingError(`${name} is not available in this version of Postarella yet.`);
  }
  if (threaded && !adapter.canReply) {
    throw new UserFacingError(
      `${name} cannot take threads: Postarella cannot post replies there. ` +
        `Schedule a single post for ${name} separately.`,
    );
  }
  if (!(await isConnected(database, network))) {
    throw new UserFacingError(
      `${name} is not connected. Connect it on the Connections page first.`,
    );
  }
}

/** Joins a delivery to its part's row in post_parts (none for part 1). */
function partOfDelivery() {
  return and(eq(postParts.postId, deliveries.postId), eq(postParts.part, deliveries.part));
}

/**
 * The earliest part on the same post and network that is not sent yet and comes
 * before this delivery's part, or null. A delivery with a value here must wait.
 */
export function waitingForPart() {
  // The outer columns are written out with their table name on purpose. Drizzle
  // leaves column names unqualified in a query on one table, and inside this
  // subquery an unqualified "post_id" would mean earlier.post_id.
  return sql<number | null>`(select min(earlier.part) from deliveries earlier
    where earlier.post_id = "deliveries"."post_id"
      and earlier.network = "deliveries"."network"
      and earlier.part < "deliveries"."part"
      and earlier.status <> 'sent')`;
}

function deliveryColumns() {
  return {
    id: deliveries.id,
    postId: deliveries.postId,
    network: deliveries.network,
    part: deliveries.part,
    waitingForPart: waitingForPart(),
    textOverride: deliveries.bodyOverride,
    status: deliveries.status,
    scheduledAt: deliveries.scheduledAt,
    remoteUrl: deliveries.remoteUrl,
    error: deliveries.error,
    updatedAt: deliveries.updatedAt,
  };
}

function toDeliveryView(row: DeliveryRow): DeliveryView {
  // Only a pending delivery is waiting; a canceled one after a failed part is not.
  const waitingForPart = row.status === "pending" ? row.waitingForPart : null;
  return { ...row, network: row.network as Network, waitingForPart };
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
