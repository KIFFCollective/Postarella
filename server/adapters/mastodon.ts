// Posts to Mastodon with an access token the owner made on their own instance
// (Preferences → Development → New application). Mastodon's REST API, no SDK.
//
//   - GET  /api/v1/accounts/verify_credentials  checks the token (read:accounts)
//   - GET  /api/v2/instance                     reads the character limit
//   - POST /api/v1/statuses                     publishes (write:statuses)
//
// Sources (checked 2026-12-03): docs.joinmastodon.org (methods/statuses,
// methods/accounts, entities/Instance), via github.com/mastodon/documentation.
//
// The delivery id is sent as the Idempotency-Key header. Mastodon remembers keys for
// an hour and refuses a second status with the same key, so a request repeated by
// the network layer cannot post twice. Postarella itself still never retries.

import type { MastodonLimits } from "../limits.ts";
import { PublishError, type PublishJob, type PublishResult } from "./types.ts";

export interface MastodonCredentials {
  /** The instance's origin, for example "https://mastodon.social". */
  instanceUrl: string;
  accessToken: string;
}

export interface MastodonAccount {
  /** "user@instance", for the dashboard. */
  address: string;
  limits: MastodonLimits;
}

/**
 * Turns what the owner typed ("mastodon.social", "https://mastodon.social/") into
 * an https origin. Returns null if it is not a usable https address.
 */
export function normalizeInstanceUrl(input: string): string | null {
  const trimmed = input.trim();
  const withScheme = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (!URL.canParse(withScheme)) return null;
  const url = new URL(withScheme);
  // Tokens only ever travel over https.
  if (url.protocol !== "https:" || url.hostname === "") return null;
  return url.origin;
}

/** Checks the token and reads the instance's limits. Used when connecting. */
export async function verifyMastodon(credentials: MastodonCredentials): Promise<MastodonAccount> {
  const response = await callApi(credentials, "GET", "/api/v1/accounts/verify_credentials");
  if (response.status === 401 || response.status === 403) {
    throw new PublishError(
      "Mastodon did not accept the access token. Check it has the read:accounts and write:statuses scopes.",
      { credentialsRejected: true },
    );
  }
  if (!response.ok) {
    throw new PublishError(describeFailure("check the Mastodon account", response.status));
  }
  const account = (await response.json()) as { username: string };
  const host = new URL(credentials.instanceUrl).hostname;

  return { address: `${account.username}@${host}`, limits: await readLimits(credentials) };
}

/** Publishes one status with the account's default visibility. */
export async function publishToMastodon(
  job: PublishJob,
  credentials: MastodonCredentials,
): Promise<PublishResult> {
  const response = await callApi(credentials, "POST", "/api/v1/statuses", {
    body: { status: job.text },
    idempotencyKey: job.idempotencyKey,
  });

  if (response.status === 401 || response.status === 403) {
    throw new PublishError("Mastodon did not accept the access token.", {
      credentialsRejected: true,
    });
  }
  if (response.status === 422) {
    // Mastodon's 422 message is free text (for example "Validation failed: ..."),
    // which is not shown (SPEC section 12). The usual cause is the length limit.
    throw new PublishError(
      "Mastodon refused the post as invalid (422). The text may be over the instance's limit.",
    );
  }
  if (!response.ok) {
    throw new PublishError(describeFailure("post to Mastodon", response.status));
  }

  const status = (await response.json()) as { id: string; url: string | null };
  return {
    remoteId: status.id,
    url: status.url ?? `${credentials.instanceUrl}/web/statuses/${status.id}`,
  };
}

/**
 * Reads the status limits from GET /api/v2/instance (Mastodon 4.0+), falling back
 * to /api/v1/instance, which older servers and some forks still serve with the same
 * configuration block. Never guesses 500.
 */
async function readLimits(credentials: MastodonCredentials): Promise<MastodonLimits> {
  for (const path of ["/api/v2/instance", "/api/v1/instance"]) {
    const response = await callApi(credentials, "GET", path);
    if (!response.ok) continue;
    const body = (await response.json()) as {
      configuration?: {
        statuses?: {
          max_characters?: unknown;
          characters_reserved_per_url?: unknown;
          max_media_attachments?: unknown;
        };
        media_attachments?: {
          image_size_limit?: unknown;
          description_limit?: unknown;
          supported_mime_types?: unknown;
        };
      };
    };
    const statuses = body.configuration?.statuses;
    const media = body.configuration?.media_attachments;
    if (typeof statuses?.max_characters === "number") {
      return {
        maxCharacters: statuses.max_characters,
        charactersReservedPerUrl: numberOr(statuses.characters_reserved_per_url, 23),
        // Media limits are optional: limits.ts falls back to mastodon.social's values.
        ...optionalNumber("maxMediaAttachments", statuses.max_media_attachments),
        ...optionalNumber("imageSizeLimit", media?.image_size_limit),
        ...optionalNumber("descriptionLimit", media?.description_limit),
        ...(Array.isArray(media?.supported_mime_types)
          ? {
              supportedMimeTypes: media.supported_mime_types.filter(
                (type): type is string => typeof type === "string",
              ),
            }
          : {}),
      };
    }
  }
  throw new PublishError(
    "Could not read this Mastodon instance's character limit, so Postarella cannot check post length.",
  );
}

async function callApi(
  credentials: MastodonCredentials,
  method: "GET" | "POST",
  path: string,
  options: { body?: unknown; idempotencyKey?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = { Authorization: `Bearer ${credentials.accessToken}` };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  try {
    const init: RequestInit = { method, headers };
    if (options.body !== undefined) init.body = JSON.stringify(options.body);
    return await fetch(`${credentials.instanceUrl}${path}`, init);
  } catch {
    throw new PublishError(
      "Could not reach the Mastodon instance. Check the address and try again.",
    );
  }
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" ? value : fallback;
}

function optionalNumber<K extends string>(key: K, value: unknown): Partial<Record<K, number>> {
  return typeof value === "number" ? ({ [key]: value } as Record<K, number>) : {};
}

function describeFailure(action: string, status: number): string {
  return `Could not ${action}: the instance answered ${status}.`;
}
