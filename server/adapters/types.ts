// SPDX-License-Identifier: AGPL-3.0-or-later
// The shape every network adapter follows (SPEC section 10). An adapter turns one
// delivery into one public post on one network. It never retries: a failed or
// uncertain send is reported and the owner decides what to do (SPEC section 9).

export const NETWORKS = ["bluesky", "discord", "mastodon", "x", "youtube"] as const;
export type Network = (typeof NETWORKS)[number];

/** Names for people, used in messages and on the dashboard. */
export const NETWORK_NAMES: Record<Network, string> = {
  bluesky: "Bluesky",
  discord: "Discord",
  mastodon: "Mastodon",
  x: "X",
  youtube: "YouTube",
};

export interface PublishJob {
  text: string;
  /**
   * Unique per delivery. Networks that support it (Mastodon's Idempotency-Key)
   * use it to refuse a duplicate if the same request arrives twice.
   */
  idempotencyKey: string;
  /** Images in the order they appear in the post. Empty for a text-only post. */
  media: PublishMedia[];
  /**
   * Set for part 2 and later of a thread: the earlier posts this one replies to, as
   * the network returned them. Absent for a post that starts a thread or stands alone.
   */
  replyTo?: ReplyTarget;
}

/** A post already sent on the same network, as its adapter reported it. */
export interface RemotePost {
  remoteId: string;
  /** Bluesky's record CID; undefined on other networks. */
  cid?: string;
}

/** What a reply needs: the thread's first post and the post directly above it. */
export interface ReplyTarget {
  root: RemotePost;
  parent: RemotePost;
}

/**
 * One image to attach. The file is read only when the adapter calls `read`, so an
 * adapter that uploads images one at a time holds one in memory at a time.
 */
export interface PublishMedia {
  /** Checked from the file's bytes: image/jpeg, image/png, image/gif or image/webp. */
  mime: string;
  /** Empty when the owner gave none. */
  altText: string;
  /** Size in bytes. */
  bytes: number;
  read(): Promise<Blob>;
}

export interface PublishResult {
  /** The network's id for the new post, for example a Bluesky at:// URI. */
  remoteId: string;
  /** A link a person can open in a browser. */
  url: string;
  /** Bluesky's record CID, which a reply to this post must name. */
  cid?: string;
}

/**
 * Thrown by adapters. `message` is safe to show the owner (no credentials, no raw
 * response bodies). `credentialsRejected` is true when the network refused the
 * stored credentials, so the connection can be marked as needing attention.
 */
export class PublishError extends Error {
  override name = "PublishError";
  readonly credentialsRejected: boolean;

  constructor(message: string, options: { credentialsRejected?: boolean } = {}) {
    super(message);
    this.credentialsRejected = options.credentialsRejected ?? false;
  }
}

export interface Adapter {
  network: Network;
  /**
   * True when a post can reply to an earlier one, so the network can take a thread.
   * A network that cannot is refused for multi-part posts at schedule time.
   */
  canReply: boolean;
  /**
   * Publishes one post. `credentials` is the decrypted object the connection stored
   * for this network. Throws PublishError with a readable message; never retries.
   */
  publish(job: PublishJob, credentials: unknown): Promise<PublishResult>;
}
