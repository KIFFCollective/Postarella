// SPDX-License-Identifier: AGPL-3.0-or-later
// Posts to X with the owner's OAuth 2.0 user access token, which Better Auth stores
// and refreshes (see server/services/x-token.ts). X API v2, no SDK.
//
//   POST /2/media/upload    multipart: media, media_category  ->  {"data": {"id"}}
//   POST /2/media/metadata  {"id", "metadata": {"alt_text": {"text"}}}  (if alt text)
//   POST /2/tweets          {"text", "media": {"media_ids": [...]},
//                            "reply": {"in_reply_to_tweet_id"}}  ->  201 {"data": {"id"}}
//
// Uploads need the media.write scope. Each alt text request costs about $0.005.
//
// Sources (checked 2026-12-03, media 2026-12-07): docs.x.com create-post, upload-media,
// media-upload-chunked, create-media-metadata, rate-limits, response-codes-and-errors,
// pricing.
//
// X has no idempotency key. A send that times out is caught by the stuck sweep and
// reported as "may or may not have been published", like Bluesky.
// Each post costs money (SPEC section 14). Postarella never retries on its own.

import { PublishError, type PublishJob, type PublishMedia, type PublishResult } from "./types.ts";

const API = "https://api.x.com/2";

/** How many times to ask whether a GIF has been processed before giving up. */
const PROCESSING_POLL_ATTEMPTS = 10;

export interface XCredentials {
  accessToken: string;
}

export async function publishToX(
  job: PublishJob,
  credentials: XCredentials,
): Promise<PublishResult> {
  // Uploads publish nothing, so a failure before the last request leaves nothing
  // public. One image at a time, so only one file is in memory at once.
  const mediaIds: string[] = [];
  for (const [index, item] of job.media.entries()) {
    mediaIds.push(await uploadImage(credentials, item, index + 1));
  }

  // With images, the text may be empty; X then needs no `text` field.
  const post: {
    text?: string;
    media?: { media_ids: string[] };
    reply?: { in_reply_to_tweet_id: string };
  } = {};
  if (job.text.trim() !== "") post.text = job.text;
  if (mediaIds.length > 0) post.media = { media_ids: mediaIds };
  // A later part of a thread replies to the part directly above it.
  if (job.replyTo) post.reply = { in_reply_to_tweet_id: job.replyTo.parent.remoteId };

  const response = await callApi(credentials, "POST", "/tweets", { json: post });
  if (response.status === 201 || response.ok) {
    const body = (await response.json()) as { data: { id: string } };
    return { remoteId: body.data.id, url: `https://x.com/i/web/status/${body.data.id}` };
  }
  throw new PublishError(await describeFailure(response, "the post"), {
    credentialsRejected: response.status === 401,
  });
}

/** Uploads one image in a single request, adds its alt text, and returns its id. */
async function uploadImage(
  credentials: XCredentials,
  item: PublishMedia,
  position: number,
): Promise<string> {
  const form = new FormData();
  form.append("media", await item.read(), `image-${position}`);
  // A GIF goes in its own category so X keeps it animated.
  form.append("media_category", item.mime === "image/gif" ? "tweet_gif" : "tweet_image");

  const response = await callApi(credentials, "POST", "/media/upload", { form });
  if (!response.ok) {
    throw new PublishError(await describeFailure(response, `image ${position}`), {
      credentialsRejected: response.status === 401,
    });
  }
  const body = (await response.json()) as { data: UploadedMedia };
  const id = body.data.id;
  await waitUntilProcessed(credentials, body.data, position);

  if (item.altText !== "") {
    const metadata = await callApi(credentials, "POST", "/media/metadata", {
      json: { id, metadata: { alt_text: { text: item.altText } } },
    });
    if (!metadata.ok) {
      throw new PublishError(await describeFailure(metadata, `the alt text of image ${position}`), {
        credentialsRejected: metadata.status === 401,
      });
    }
    await metadata.body?.cancel();
  }
  return id;
}

interface UploadedMedia {
  id: string;
  processing_info?: { state?: string; check_after_secs?: number };
}

/**
 * Still images are usually ready at once. An animated GIF may come back with
 * `processing_info`; then X's status command says when it is done.
 */
async function waitUntilProcessed(
  credentials: XCredentials,
  media: UploadedMedia,
  position: number,
): Promise<void> {
  let info = media.processing_info;
  for (let attempt = 0; info && info.state !== "succeeded"; attempt++) {
    if (info.state === "failed" || attempt >= PROCESSING_POLL_ATTEMPTS) {
      throw new PublishError(`X could not process image ${position}. Nothing was posted.`);
    }
    const seconds = Math.min(Math.max(info.check_after_secs ?? 1, 1), 5);
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
    const response = await callApi(
      credentials,
      "GET",
      `/media/upload?command=STATUS&media_id=${encodeURIComponent(media.id)}`,
    );
    if (!response.ok) {
      throw new PublishError(await describeFailure(response, `image ${position}`));
    }
    info = ((await response.json()) as { data: UploadedMedia }).data.processing_info;
  }
}

async function callApi(
  credentials: XCredentials,
  method: "GET" | "POST",
  path: string,
  options: { json?: unknown; form?: FormData } = {},
): Promise<Response> {
  const headers: Record<string, string> = { Authorization: `Bearer ${credentials.accessToken}` };
  const init: RequestInit = { method, headers };
  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(options.json);
  }
  // fetch sets the multipart Content-Type, with its boundary, for a FormData body.
  if (options.form) init.body = options.form;
  try {
    return await fetch(`${API}${path}`, init);
  } catch {
    throw new PublishError("Could not reach X. Check X's status before retrying.");
  }
}

/**
 * A message for a failed post. Only the status, X's problem `type` and the rate limit
 * reset time are used; X's free-text `detail` is never shown (SPEC section 12).
 */
async function describeFailure(response: Response, what: string): Promise<string> {
  const type = await problemType(response);
  switch (response.status) {
    case 401:
      return "X did not accept the access token. Reconnect X on the Connections page.";
    case 402:
      return `X refused ${what} because the X API credits are used up. Add credits at console.x.com, then retry.`;
    case 403:
      return type?.endsWith("/missing-scopes")
        ? "X says the connection is missing a permission. Reconnect X on the Connections page."
        : `X refused ${what} (403${type ? `, ${shortType(type)}` : ""}).`;
    case 429:
      return `X's rate limit was reached${resetTime(response)}. Retry after that.`;
    default:
      return `X refused ${what} (${response.status}${type ? `, ${shortType(type)}` : ""}).`;
  }
}

async function problemType(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { type?: unknown };
    return typeof body.type === "string" ? body.type : null;
  } catch {
    return null;
  }
}

/** "https://api.x.com/2/problems/usage-capped" -> "usage-capped". Only safe characters. */
function shortType(type: string): string {
  const last = type.split("/").pop() ?? "";
  return /^[a-z0-9-]{1,40}$/.test(last) ? last : "unknown";
}

function resetTime(response: Response): string {
  const reset = Number(response.headers.get("x-rate-limit-reset"));
  if (!Number.isFinite(reset) || reset <= 0) return "";
  return ` until ${new Date(reset * 1000).toISOString().slice(11, 16)} UTC`;
}
