// The shape every network adapter follows (SPEC section 10). An adapter turns one
// delivery into one public post on one network. It never retries: a failed or
// uncertain send is reported and the owner decides what to do (SPEC section 9).

export const NETWORKS = ["bluesky", "mastodon", "x", "youtube"] as const;
export type Network = (typeof NETWORKS)[number];

/** Names for people, used in messages and on the dashboard. */
export const NETWORK_NAMES: Record<Network, string> = {
  bluesky: "Bluesky",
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
  // Images and video arrive in M4. Until then this is always empty.
  media: { bytes: ReadableStream; mime: string; altText?: string }[];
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
