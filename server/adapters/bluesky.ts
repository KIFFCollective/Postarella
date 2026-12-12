// SPDX-License-Identifier: AGPL-3.0-or-later
// Posts to Bluesky with a handle and an app password, using the AT Protocol's
// HTTP API (XRPC) directly. No SDK: two requests are all a text post needs.
//
//   1. com.atproto.server.createSession: trade the handle and app password for a
//      short-lived access token.
//   2. com.atproto.repo.uploadBlob, once per image: send the raw file, get back a
//      blob reference. Unused blobs are deleted by the server after a while.
//   3. com.atproto.repo.createRecord: write an app.bsky.feed.post record, with the
//      images (and their alt text) in an app.bsky.embed.images embed.
//
// Sources (checked 2026-12-03): the lexicons in github.com/bluesky-social/atproto
// and docs.bsky.app (creating a post, rate limits).
//
// A new session is made for every post rather than stored and refreshed. That is
// simpler, and well inside Bluesky's limit of 30 sessions per 5 minutes and 300 per
// day per account. The dispatcher sends at most 5 posts a minute to stay under it.

import { findLinks } from "../../shared/links.ts";
import {
  PublishError,
  type PublishJob,
  type PublishMedia,
  type PublishResult,
  type RemotePost,
  type ReplyTarget,
} from "./types.ts";

/** Where Bluesky-hosted accounts sign in (the "entryway"). */
export const BLUESKY_SERVICE = "https://bsky.social";

export interface BlueskyCredentials {
  /** Handle (for example "alice.bsky.social") or account email. */
  identifier: string;
  appPassword: string;
}

export interface BlueskySession {
  accessJwt: string;
  did: string;
  handle: string;
  /** The account's own server (PDS). Writes go there. */
  serviceUrl: string;
}

/** Signs in. Also used to check credentials when the owner connects Bluesky. */
export async function createBlueskySession(
  credentials: BlueskyCredentials,
): Promise<BlueskySession> {
  const response = await callXrpc(BLUESKY_SERVICE, "com.atproto.server.createSession", {
    identifier: credentials.identifier,
    password: credentials.appPassword,
  });

  if (!response.ok) {
    const code = await readErrorCode(response);
    if (code === "AuthFactorTokenRequired") {
      throw new PublishError(
        "Bluesky asked for an email sign-in code. Use an app password instead of your main password.",
        { credentialsRejected: true },
      );
    }
    if (response.status === 401) {
      throw new PublishError("Bluesky did not accept the handle or app password.", {
        credentialsRejected: true,
      });
    }
    throw new PublishError(describeFailure("sign in to Bluesky", response.status, code));
  }

  const body = (await response.json()) as {
    accessJwt: string;
    did: string;
    handle: string;
    didDoc?: unknown;
  };
  return {
    accessJwt: body.accessJwt,
    did: body.did,
    handle: body.handle,
    serviceUrl: findPdsUrl(body.didDoc) ?? BLUESKY_SERVICE,
  };
}

/** Publishes one text post. Throws PublishError with a message safe to show. */
export async function publishToBluesky(
  job: PublishJob,
  credentials: BlueskyCredentials,
): Promise<PublishResult> {
  const session = await createBlueskySession(credentials);
  const images: EmbeddedImage[] = [];
  // One at a time, so only one file is in memory at once.
  for (const item of job.media) {
    images.push({ alt: item.altText, image: await uploadBlob(session, item) });
  }
  const record = buildPostRecord(job.text, new Date(), images, job.replyTo);

  const response = await callXrpc(
    session.serviceUrl,
    "com.atproto.repo.createRecord",
    { repo: session.did, collection: "app.bsky.feed.post", record },
    session.accessJwt,
  );
  if (!response.ok) {
    const code = await readErrorCode(response);
    throw new PublishError(describeFailure("post to Bluesky", response.status, code));
  }

  const body = (await response.json()) as { uri: string; cid: string };
  return { remoteId: body.uri, cid: body.cid, url: postUrlFromUri(body.uri) };
}

/** An image in an app.bsky.embed.images embed. `alt` is required, and may be empty. */
export interface EmbeddedImage {
  alt: string;
  /** The blob reference uploadBlob returned, passed back unchanged. */
  image: unknown;
}

/**
 * The post record: the text, when it was made, facets for clickable links, and any
 * images. Images are sent without an aspect ratio, because reading one would mean
 * decoding the file; Bluesky's apps work it out themselves.
 */
export function buildPostRecord(
  text: string,
  createdAt: Date,
  images: EmbeddedImage[] = [],
  replyTo?: ReplyTarget,
) {
  const facets = findLinkFacets(text);
  return {
    $type: "app.bsky.feed.post",
    text,
    createdAt: createdAt.toISOString(),
    ...(replyTo ? { reply: replyRef(replyTo) } : {}),
    ...(facets.length > 0 ? { facets } : {}),
    ...(images.length > 0 ? { embed: { $type: "app.bsky.embed.images", images } } : {}),
  };
}

/**
 * The `reply` field of a post record (`app.bsky.feed.post#replyRef`): strong
 * references (URI and CID) to the thread's root and to the direct parent.
 */
function replyRef(replyTo: ReplyTarget) {
  return { root: strongRef(replyTo.root), parent: strongRef(replyTo.parent) };
}

function strongRef(post: RemotePost) {
  if (!post.cid) {
    // Posts sent before M6 did not keep their CID, so they cannot be replied to.
    throw new PublishError(
      "The earlier Bluesky post's CID is missing, so this reply cannot be linked to it.",
    );
  }
  return { uri: post.remoteId, cid: post.cid };
}

/** Uploads one image to the account's PDS and returns its blob reference. */
async function uploadBlob(session: BlueskySession, item: PublishMedia): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${session.serviceUrl}/xrpc/com.atproto.repo.uploadBlob`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.accessJwt}`, "Content-Type": item.mime },
      body: await item.read(),
    });
  } catch {
    throw new PublishError("Could not reach Bluesky to upload an image. Nothing was posted.");
  }
  if (!response.ok) {
    const code = await readErrorCode(response);
    throw new PublishError(describeFailure("upload an image to Bluesky", response.status, code));
  }
  const body = (await response.json()) as { blob: unknown };
  return body.blob;
}

export interface LinkFacet {
  index: { byteStart: number; byteEnd: number };
  features: { $type: "app.bsky.richtext.facet#link"; uri: string }[];
}

/**
 * Bluesky does not find links in post text by itself: the client marks each one
 * with a "facet". Facet positions count bytes of the UTF-8 text, start inclusive
 * and end exclusive (app.bsky.richtext.facet#byteSlice). JavaScript strings count
 * UTF-16 units, so positions are converted by encoding the text before each link.
 */
export function findLinkFacets(text: string): LinkFacet[] {
  const encoder = new TextEncoder();
  const facets: LinkFacet[] = [];

  for (const { url, index } of findLinks(text)) {
    const byteStart = encoder.encode(text.slice(0, index)).length;
    const byteEnd = byteStart + encoder.encode(url).length;
    facets.push({
      index: { byteStart, byteEnd },
      features: [{ $type: "app.bsky.richtext.facet#link", uri: url }],
    });
  }
  return facets;
}

/**
 * Turns "at://did:plc:abc/app.bsky.feed.post/3k4duaz5vfs2b" into the web link
 * "https://bsky.app/profile/did:plc:abc/post/3k4duaz5vfs2b". The DID is used
 * rather than the handle because it never changes.
 */
export function postUrlFromUri(uri: string): string {
  const [did, , recordKey] = uri.replace("at://", "").split("/");
  return `https://bsky.app/profile/${did}/post/${recordKey}`;
}

/** Reads the account's PDS address from its DID document, if one was returned. */
function findPdsUrl(didDoc: unknown): string | null {
  if (typeof didDoc !== "object" || didDoc === null) return null;
  const services = (didDoc as { service?: unknown }).service;
  if (!Array.isArray(services)) return null;

  for (const service of services) {
    const { id, serviceEndpoint } = service as { id?: unknown; serviceEndpoint?: unknown };
    if (
      typeof id === "string" &&
      id.endsWith("#atproto_pds") &&
      typeof serviceEndpoint === "string"
    ) {
      // Only follow an https address; anything else falls back to the entryway.
      return serviceEndpoint.startsWith("https://") ? serviceEndpoint : null;
    }
  }
  return null;
}

async function callXrpc(
  serviceUrl: string,
  method: string,
  body: unknown,
  accessJwt?: string,
): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (accessJwt) headers.Authorization = `Bearer ${accessJwt}`;
  try {
    return await fetch(`${serviceUrl}/xrpc/${method}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
  } catch {
    throw new PublishError("Could not reach Bluesky. Check the network and try again.");
  }
}

/**
 * XRPC errors are JSON with an "error" name such as "RateLimitExceeded". Only that
 * name is kept, and only if it looks like one: free-text messages from another
 * service are never shown (SPEC section 12).
 */
async function readErrorCode(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === "string" && /^[A-Za-z]{1,64}$/.test(body.error)
      ? body.error
      : null;
  } catch {
    return null;
  }
}

function describeFailure(action: string, status: number, code: string | null): string {
  return `Could not ${action}: Bluesky answered ${status}${code ? ` (${code})` : ""}.`;
}
