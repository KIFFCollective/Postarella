// Posts to X with the owner's OAuth 2.0 user access token, which Better Auth stores
// and refreshes (see server/services/x-token.ts). X API v2, no SDK.
//
//   POST https://api.x.com/2/tweets  {"text": "..."}  ->  201 {"data": {"id", "text"}}
//
// Sources (checked 2026-12-03): docs.x.com create-post, rate-limits,
// response-codes-and-errors, pricing.
//
// X has no idempotency key. A send that times out is caught by the stuck sweep and
// reported as "may or may not have been published", like Bluesky.
// Each post costs money (SPEC section 14). Postarella never retries on its own.

import { PublishError, type PublishJob, type PublishResult } from "./types.ts";

export interface XCredentials {
  accessToken: string;
}

export async function publishToX(
  job: PublishJob,
  credentials: XCredentials,
): Promise<PublishResult> {
  let response: Response;
  try {
    response = await fetch("https://api.x.com/2/tweets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: job.text }),
    });
  } catch {
    throw new PublishError("Could not reach X. Check X's status before retrying.");
  }

  if (response.status === 201 || response.ok) {
    const body = (await response.json()) as { data: { id: string } };
    return { remoteId: body.data.id, url: `https://x.com/i/web/status/${body.data.id}` };
  }
  throw new PublishError(await describeFailure(response), {
    credentialsRejected: response.status === 401,
  });
}

/**
 * A message for a failed post. Only the status, X's problem `type` and the rate limit
 * reset time are used; X's free-text `detail` is never shown (SPEC section 12).
 */
async function describeFailure(response: Response): Promise<string> {
  const type = await problemType(response);
  switch (response.status) {
    case 401:
      return "X did not accept the access token. Reconnect X on the Connections page.";
    case 402:
      return "X refused the post because the X API credits are used up. Add credits at console.x.com, then retry.";
    case 403:
      return type?.endsWith("/missing-scopes")
        ? "X says the connection is missing a permission. Reconnect X on the Connections page."
        : `X refused the post (403${type ? `, ${shortType(type)}` : ""}).`;
    case 429:
      return `X's rate limit was reached${resetTime(response)}. Retry after that.`;
    default:
      return `X refused the post (${response.status}${type ? `, ${shortType(type)}` : ""}).`;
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
