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
   * Publishes one post. `credentials` is the decrypted object the connection stored
   * for this network. Throws PublishError with a readable message; never retries.
   */
  publish(job: PublishJob, credentials: unknown): Promise<PublishResult>;
}
