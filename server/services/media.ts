// SPDX-License-Identifier: AGPL-3.0-or-later
// Media: images stored in R2 and listed in the `media` table, waiting to be attached
// to posts. Files arrive two ways: uploaded from the dashboard (the Images page), or
// fetched from a URL by the `upload_media` tool. Both end in `saveImage`.
//
// Each file is stored under a key the server chooses ("media/<id>"). The type comes
// from the file's first bytes, never from a file name or a header (SPEC section 12).

import { deliveries, media, posts } from "@schema";
import { desc, eq, inArray } from "void/db";
import type { PublishMedia } from "../adapters/types.ts";
import type { Database } from "../database.ts";
import { UserFacingError } from "../errors.ts";
import { newId } from "../ids.ts";
import { MAX_MEDIA_BYTES, SNIFF_BYTES, sniffImageType } from "../media-types.ts";
import { fetchPublicImage } from "../safe-fetch.ts";

/**
 * The longest alt text Postarella stores. Each network has its own, often lower,
 * limit, checked when a post is scheduled (server/limits.ts).
 */
export const MAX_ALT_TEXT_LENGTH = 2000;

/**
 * The part of an R2 bucket this service uses. Void's `storage` (an R2Bucket) fits it,
 * and tests pass a small in-memory stand-in.
 */
export interface MediaStore {
  put(
    key: string,
    value: Uint8Array<ArrayBuffer>,
    options: { httpMetadata: { contentType: string } },
  ): Promise<unknown>;
  get(key: string): Promise<{ blob(): Promise<Blob> } | null>;
  delete(key: string): Promise<void>;
}

export interface MediaView {
  id: string;
  mime: string;
  /** Size in bytes. */
  bytes: number;
  altText: string;
  createdAt: string;
}

/** Checks and stores one image. Returns its new media record. */
export async function saveImage(
  database: Database,
  store: MediaStore,
  input: { data: Uint8Array<ArrayBuffer>; altText?: string },
  now = new Date(),
): Promise<MediaView> {
  const altText = checkAltText(input.altText ?? "");
  if (input.data.byteLength === 0) throw new UserFacingError("The file is empty.");
  if (input.data.byteLength > MAX_MEDIA_BYTES) {
    throw new UserFacingError(`The image is larger than ${MAX_MEDIA_BYTES / (1024 * 1024)} MB.`);
  }
  const mime = sniffImageType(input.data.subarray(0, SNIFF_BYTES));
  if (!mime) throw new UserFacingError("Only JPEG, PNG, GIF and WebP images can be uploaded.");

  const id = newId();
  const r2Key = `media/${id}`;
  await store.put(r2Key, input.data, { httpMetadata: { contentType: mime } });

  const record = {
    id,
    r2Key,
    mime,
    bytes: input.data.byteLength,
    altText,
    createdAt: now.toISOString(),
  };
  try {
    await database.insert(media).values(record);
  } catch (error) {
    // Without its row the file could never be found or deleted, so remove it.
    await store.delete(r2Key);
    throw error;
  }
  return toView(record);
}

/** Fetches an image from a public URL with every SSRF check, then stores it. */
export async function uploadMediaFromUrl(
  database: Database,
  store: MediaStore,
  url: string,
  altText = "",
): Promise<MediaView> {
  // Check the alt text first, so a bad request does not download anything.
  checkAltText(altText);
  const image = await fetchPublicImage(url);
  return saveImage(database, store, { data: image.data, altText });
}

/** Every stored image, newest first. */
export async function listMedia(database: Database): Promise<MediaView[]> {
  const rows = await database.select().from(media).orderBy(desc(media.createdAt));
  return rows.map(toView);
}

/**
 * The records for `ids`, in the same order. Throws if any id is unknown, so a post
 * can never be scheduled with an image that does not exist.
 */
export async function findMedia(database: Database, ids: string[]): Promise<MediaView[]> {
  const found = await findExistingMedia(database, ids);
  const missing = ids.find((id) => !found.some((item) => item.id === id));
  if (missing !== undefined) throw new UserFacingError(`No image has the id ${missing}.`);
  return found;
}

/** The records for `ids` that still exist, in the same order. */
export async function findExistingMedia(database: Database, ids: string[]): Promise<MediaView[]> {
  if (ids.length === 0) return [];
  const rows = await database.select().from(media).where(inArray(media.id, ids));
  return ids.flatMap((id) => {
    const row = rows.find((candidate) => candidate.id === id);
    return row ? [toView(row)] : [];
  });
}

/** Replaces an image's alt text. */
export async function setAltText(
  database: Database,
  id: string,
  altText: string,
): Promise<MediaView> {
  const checked = checkAltText(altText);
  const [row] = await database
    .update(media)
    .set({ altText: checked })
    .where(eq(media.id, id))
    .returning();
  if (!row) throw new UserFacingError(`No image has the id ${id}.`);
  return toView(row);
}

/**
 * Deletes an image, unless a post still waiting to be sent uses it. Posts already
 * sent keep their media id in the database; the networks have their own copy.
 */
export async function deleteMedia(database: Database, store: MediaStore, id: string) {
  const [row] = await database.select().from(media).where(eq(media.id, id));
  if (!row) throw new UserFacingError(`No image has the id ${id}.`);
  if (await isWaitingToSend(database, id)) {
    throw new UserFacingError(
      "This image is attached to a post that has not been sent yet. Cancel that post first.",
    );
  }
  await database.delete(media).where(eq(media.id, id));
  await store.delete(row.r2Key);
}

/** The file for one image, for serving it to the owner's browser. */
export async function readMediaFile(
  database: Database,
  store: MediaStore,
  id: string,
): Promise<{ blob: Blob; mime: string } | null> {
  const [row] = await database.select().from(media).where(eq(media.id, id));
  if (!row) return null;
  const object = await store.get(row.r2Key);
  if (!object) return null;
  return { blob: await object.blob(), mime: row.mime };
}

/**
 * Images ready to hand to an adapter. Each file is read from R2 only when the
 * adapter asks for it, so at most one image is held in memory at a time.
 */
export async function mediaForPublishing(
  database: Database,
  store: MediaStore,
  ids: string[],
): Promise<PublishMedia[]> {
  const rows = await database.select().from(media).where(inArray(media.id, ids));
  return ids.map((id) => {
    const row = rows.find((candidate) => candidate.id === id);
    if (!row) throw new UserFacingError("An image attached to this post has been deleted.");
    return {
      mime: row.mime,
      altText: row.altText,
      bytes: row.bytes,
      async read() {
        const object = await store.get(row.r2Key);
        if (!object) throw new UserFacingError("An image attached to this post is missing.");
        return object.blob();
      },
    };
  });
}

/** Parses a post's `media_ids` column. */
export function parseMediaIds(value: string): string[] {
  const parsed: unknown = JSON.parse(value);
  return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
}

async function isWaitingToSend(database: Database, mediaId: string): Promise<boolean> {
  const rows = await database
    .select({ mediaIds: posts.mediaIds })
    .from(posts)
    .innerJoin(deliveries, eq(deliveries.postId, posts.id))
    .where(inArray(deliveries.status, ["pending", "sending"]));
  return rows.some((row) => parseMediaIds(row.mediaIds).includes(mediaId));
}

function checkAltText(altText: string): string {
  const trimmed = altText.trim();
  if (trimmed.length > MAX_ALT_TEXT_LENGTH) {
    throw new UserFacingError(
      `Alt text can be at most ${MAX_ALT_TEXT_LENGTH} characters (it has ${trimmed.length}).`,
    );
  }
  return trimmed;
}

function toView(row: MediaView & { r2Key: string }): MediaView {
  return {
    id: row.id,
    mime: row.mime,
    bytes: row.bytes,
    altText: row.altText,
    createdAt: row.createdAt,
  };
}
