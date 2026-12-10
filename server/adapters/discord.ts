// SPDX-License-Identifier: AGPL-3.0-or-later
// Posts to one Discord channel with a channel webhook URL the owner made in Discord
// (Server Settings, Integrations, Webhooks). No bot and no bot token (DECISIONS
// 2026-12-07), so posts in an announcement channel are not crossposted.
//
//   - GET  /webhooks/{id}/{token}            checks the webhook; free, posts nothing
//   - POST /webhooks/{id}/{token}?wait=true  posts text and images in one request
//
// Sources (checked 2026-12-07): docs.discord.com/developers/resources/webhook,
// resources/message (allowed mentions, attachments) and reference (file uploads).
//
// The webhook URL is a secret: anyone who has it can post to the channel. It is
// stored encrypted and never logged or shown; error messages name only the status.
//
// Discord has no idempotency key, so a request repeated by the network layer could
// post twice. Postarella itself never retries (SPEC section 9).

import { PublishError, type PublishJob, type PublishResult } from "./types.ts";

/** Discord's API version and origin. Every request goes here and nowhere else. */
const API_BASE = "https://discord.com/api/v10";

// Hosts Discord has served webhook URLs from. Whatever the owner pastes, requests
// always go to API_BASE, so a pasted URL can never send the token to another host.
const WEBHOOK_HOSTS = new Set([
  "discord.com",
  "discordapp.com",
  "canary.discord.com",
  "ptb.discord.com",
]);

export interface DiscordCredentials {
  webhookId: string;
  webhookToken: string;
  /** The server the channel belongs to, used to build message links. */
  guildId: string;
}

export interface DiscordWebhook {
  name: string;
  guildId: string;
  channelId: string;
}

/**
 * Reads the webhook id and token from a URL such as
 * https://discord.com/api/webhooks/123/abc. Returns null if it is not a Discord
 * webhook URL.
 */
export function parseWebhookUrl(input: string): { webhookId: string; webhookToken: string } | null {
  const trimmed = input.trim();
  if (!URL.canParse(trimmed)) return null;
  const url = new URL(trimmed);
  if (url.protocol !== "https:" || !WEBHOOK_HOSTS.has(url.hostname)) return null;
  // The path may carry an API version: /api/webhooks/... or /api/v10/webhooks/...
  const match = /^\/api(?:\/v\d+)?\/webhooks\/(\d+)\/([\w-]+)\/?$/.exec(url.pathname);
  if (!match) return null;
  return { webhookId: match[1]!, webhookToken: match[2]! };
}

/**
 * Checks that the webhook exists and reads its name and server. Used when
 * connecting. A webhook in a direct message has no server; those are refused.
 */
export async function verifyDiscordWebhook(credentials: {
  webhookId: string;
  webhookToken: string;
}): Promise<DiscordWebhook> {
  const response = await callWebhook(credentials, { method: "GET" });
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    throw new PublishError(
      "Discord does not know this webhook. It may have been deleted: make a new one and paste its URL.",
      { credentialsRejected: true },
    );
  }
  if (!response.ok) {
    throw new PublishError(describeFailure("check the Discord webhook", response.status));
  }
  const webhook = (await response.json()) as {
    name?: string | null;
    guild_id?: string | null;
    channel_id?: string | null;
  };
  if (!webhook.guild_id || !webhook.channel_id) {
    throw new PublishError("This webhook is not in a server channel. Use a channel webhook.");
  }
  return {
    name: webhook.name ?? "Discord webhook",
    guildId: webhook.guild_id,
    channelId: webhook.channel_id,
  };
}

/**
 * Publishes one message with up to four images, each with its alt text. A webhook
 * cannot reply to a message, so a later part of a thread is simply the next message
 * in the channel (`job.replyTo` is not used). The dispatcher sends parts in order.
 */
export async function publishToDiscord(
  job: PublishJob,
  credentials: DiscordCredentials,
): Promise<PublishResult> {
  const payload = {
    // With images, the text may be empty; Discord then needs no `content` field.
    ...(job.text.trim() !== "" ? { content: job.text } : {}),
    // Never ping anyone, even if the text contains @everyone or a role mention.
    allowed_mentions: { parse: [] },
    attachments: job.media.map((item, index) => ({
      id: index,
      filename: fileName(item.mime, index),
      ...(item.altText !== "" ? { description: item.altText } : {}),
    })),
  };

  // Discord takes every image in the same request, so all of them are in memory at
  // once. limits.ts caps each at DISCORD_MAX_IMAGE_BYTES to keep that small.
  const form = new FormData();
  form.append("payload_json", JSON.stringify(payload));
  for (const [index, item] of job.media.entries()) {
    // Discord shows an attachment as an image only if the file name has an image
    // extension, so the name is built from the type checked at upload.
    form.append(`files[${index}]`, await item.read(), fileName(item.mime, index));
  }

  const response = await callWebhook(credentials, { method: "POST", body: form, wait: true });

  // "If a webhook returns a 404 status you should not attempt to use it again"
  // (Rate Limits page), so the connection is marked as needing a new URL.
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    throw new PublishError(
      "Discord refused the webhook; it may have been deleted. Make a new webhook and reconnect Discord.",
      { credentialsRejected: true },
    );
  }
  if (response.status === 429) {
    throw new PublishError(
      "Discord is rate limiting this webhook (429). Nothing was posted; retry in a minute.",
    );
  }
  if (response.status === 400 || response.status === 413) {
    // Discord's error body is not shown (SPEC section 12).
    throw new PublishError(
      `Discord refused the message as invalid (${response.status}). The text or an image may be over its limits.`,
    );
  }
  if (!response.ok) {
    throw new PublishError(describeFailure("post to Discord", response.status));
  }

  const message = (await response.json()) as { id: string; channel_id: string };
  return {
    remoteId: message.id,
    url: messageLink(credentials.guildId, message.channel_id, message.id),
  };
}

/**
 * The link Discord's own "Copy Message Link" gives. The API docs do not document
 * this format; it is the one Discord's apps use (research R2).
 */
export function messageLink(guildId: string, channelId: string, messageId: string): string {
  return `https://discord.com/channels/${guildId}/${channelId}/${messageId}`;
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
};

function fileName(mime: string, index: number): string {
  return `image-${index + 1}.${EXTENSIONS[mime] ?? "bin"}`;
}

async function callWebhook(
  credentials: { webhookId: string; webhookToken: string },
  options: { method: "GET" | "POST"; body?: FormData; wait?: boolean },
): Promise<Response> {
  const query = options.wait ? "?wait=true" : "";
  const url = `${API_BASE}/webhooks/${credentials.webhookId}/${credentials.webhookToken}${query}`;
  try {
    // fetch sets the multipart Content-Type, with its boundary, for a FormData body.
    return await fetch(url, { method: options.method, body: options.body });
  } catch {
    // The URL holds the token, so the underlying error is not passed on.
    throw new PublishError("Could not reach Discord. Try again later.");
  }
}

function describeFailure(action: string, status: number): string {
  return `Could not ${action}: Discord answered ${status}.`;
}
