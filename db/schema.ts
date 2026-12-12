// SPDX-License-Identifier: AGPL-3.0-or-later
// Drizzle schema for Postarella's own tables.
//
// Better Auth tables (users, sessions, OAuth clients, and so on) are not declared
// here: Void generates them from the auth configuration in `auth.ts`.
//
// Every timestamp is a UTC ISO 8601 string made by `Date.toISOString()`, for example
// "2026-12-03T21:00:00.000Z". Strings in that one format sort in time order, so the
// dispatcher can compare them directly in SQL.
//

import { index, integer, primaryKey, sqliteTable, text } from "void/schema-d1";

/** A post before it is divided per network (a "wheel" in the dashboard). */
export const posts = sqliteTable("posts", {
  id: text("id").primaryKey(),
  body: text("body").notNull(),
  // JSON array of media ids, in the order the images appear in the post.
  mediaIds: text("media_ids").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
});

/**
 * The second and later parts of a thread. Part 1 is the post itself (`posts.body` and
 * `posts.media_ids`); part 2 replies to part 1, part 3 to part 2, and so on.
 */
export const postParts = sqliteTable(
  "post_parts",
  {
    postId: text("post_id")
      .notNull()
      .references(() => posts.id),
    // 2, 3, ... in thread order.
    part: integer("part").notNull(),
    body: text("body").notNull(),
    // JSON array of media ids, like `posts.media_ids`.
    mediaIds: text("media_ids").notNull().default("[]"),
  },
  (table) => [primaryKey({ columns: [table.postId, table.part] })],
);

/**
 * One part of a post going to one network (a "slice"). Its status follows SPEC
 * section 9. A thread has one delivery per network per part.
 */
export const deliveries = sqliteTable(
  "deliveries",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id),
    network: text("network").notNull(),
    // Which part of the thread this delivery sends: 1 for the post itself.
    part: integer("part").notNull().default(1),
    // Per-network text that replaces this part's body.
    bodyOverride: text("body_override"),
    scheduledAt: text("scheduled_at").notNull(),
    // pending, sending, sent, failed or canceled.
    status: text("status").notNull(),
    attempts: integer("attempts").notNull().default(0),
    remoteId: text("remote_id"),
    // Bluesky's content hash (CID) of the sent record. A reply must name its parent
    // and the thread's root by URI and CID. Null on other networks.
    remoteCid: text("remote_cid"),
    remoteUrl: text("remote_url"),
    error: text("error"),
    claimedAt: text("claimed_at"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("deliveries_status_scheduled_at_idx").on(table.status, table.scheduledAt)],
);

/** Credentials for networks connected by a form (Bluesky, Mastodon), encrypted. */
export const connections = sqliteTable("connections", {
  network: text("network").primaryKey(),
  // AES-GCM ciphertext from server/crypto.ts. Never sent to a client.
  encryptedCredentials: text("encrypted_credentials").notNull(),
  // Shown in the dashboard, for example the Bluesky handle.
  label: text("label").notNull(),
  // "connected" when the credentials last worked, "error" when they did not.
  status: text("status").notNull(),
  // Non-secret JSON the network told us when connecting, such as a Mastodon
  // instance's character limit. Null for networks that need none.
  config: text("config"),
  updatedAt: text("updated_at").notNull(),
});

/** Owner preferences such as the timezone. Keys and values are plain strings. */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/**
 * An image stored in R2, waiting to be attached to posts. The file lives at `r2Key`,
 * a key the server chose; nothing the uploader sent (such as a file name) is used.
 */
export const media = sqliteTable("media", {
  id: text("id").primaryKey(),
  r2Key: text("r2_key").notNull(),
  // Checked against the file's first bytes: image/jpeg, image/png, image/gif or image/webp.
  mime: text("mime").notNull(),
  // Size in bytes.
  bytes: integer("bytes").notNull(),
  // A description for people who cannot see the image. Empty until the owner adds one.
  altText: text("alt_text").notNull().default(""),
  createdAt: text("created_at").notNull(),
});
