// Posts to Bluesky with a handle and an app password, using the AT Protocol's
// HTTP API (XRPC) directly. No SDK: two requests are all a text post needs.
//
//   1. com.atproto.server.createSession: trade the handle and app password for a
//      short-lived access token.
//   2. com.atproto.repo.createRecord: write an app.bsky.feed.post record.
//
// Sources (checked 2026-12-03): the lexicons in github.com/bluesky-social/atproto
// and docs.bsky.app (creating a post, rate limits).
//
// A new session is made for every post rather than stored and refreshed. That is
// simpler, and well inside Bluesky's limit of 30 sessions per 5 minutes and 300 per
// day per account. The dispatcher sends at most 5 posts a minute to stay under it.

import { PublishError, type PublishJob, type PublishResult } from "./types.ts";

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
  const record = buildPostRecord(job.text, new Date());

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

  const body = (await response.json()) as { uri: string };
  return { remoteId: body.uri, url: postUrlFromUri(body.uri) };
}

/** The post record: the text, when it was made, and facets for clickable links. */
export function buildPostRecord(text: string, createdAt: Date) {
  const facets = findLinkFacets(text);
  return {
    $type: "app.bsky.feed.post",
    text,
    createdAt: createdAt.toISOString(),
    ...(facets.length > 0 ? { facets } : {}),
  };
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

  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+/g)) {
    const url = trimTrailingPunctuation(match[0]);
    if (!URL.canParse(url)) continue;

    const byteStart = encoder.encode(text.slice(0, match.index)).length;
    const byteEnd = byteStart + encoder.encode(url).length;
    facets.push({
      index: { byteStart, byteEnd },
      features: [{ $type: "app.bsky.richtext.facet#link", uri: url }],
    });
  }
  return facets;
}

// "See https://example.com." should link "https://example.com", not the full stop.
// A closing bracket is kept when the link also opened one, as in Wikipedia URLs.
function trimTrailingPunctuation(url: string): string {
  let result = url;
  while (/[.,;:!?'")\]]$/.test(result)) {
    const last = result.at(-1);
    if (last === ")" && countOf(result, "(") >= countOf(result, ")")) break;
    if (last === "]" && countOf(result, "[") >= countOf(result, "]")) break;
    result = result.slice(0, -1);
  }
  return result;
}

function countOf(text: string, character: string): number {
  return text.split(character).length - 1;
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
