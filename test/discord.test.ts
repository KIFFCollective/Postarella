// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  parseWebhookUrl,
  publishToDiscord,
  verifyDiscordWebhook,
} from "../server/adapters/discord.ts";
import { PublishError } from "../server/adapters/types.ts";
import { checkMedia, checkText } from "../server/limits.ts";
import { testMedia } from "./support/publish-media.ts";

const CREDENTIALS = { webhookId: "111", webhookToken: "tok-en_123", guildId: "999" };
const JOB = { text: "Hello", idempotencyKey: "delivery-1", media: [] };

function stubFetch(...responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("webhook URL", () => {
  it("reads the id and token from the URLs Discord hands out", () => {
    const expected = { webhookId: "123", webhookToken: "abc-DEF_9" };
    expect(parseWebhookUrl("https://discord.com/api/webhooks/123/abc-DEF_9")).toEqual(expected);
    expect(parseWebhookUrl(" https://discordapp.com/api/webhooks/123/abc-DEF_9/ ")).toEqual(
      expected,
    );
    expect(parseWebhookUrl("https://canary.discord.com/api/v10/webhooks/123/abc-DEF_9")).toEqual(
      expected,
    );
  });

  it("refuses other hosts, http and other paths", () => {
    expect(parseWebhookUrl("https://evil.example/api/webhooks/123/abc")).toBeNull();
    expect(parseWebhookUrl("http://discord.com/api/webhooks/123/abc")).toBeNull();
    expect(parseWebhookUrl("https://discord.com/channels/1/2/3")).toBeNull();
    expect(parseWebhookUrl("not a url")).toBeNull();
  });
});

describe("connecting", () => {
  it("checks the webhook with a GET to discord.com and reads its server", async () => {
    const fetchMock = stubFetch(
      Response.json({ name: "Postarella", guild_id: "999", channel_id: "555" }),
    );
    expect(await verifyDiscordWebhook(CREDENTIALS)).toEqual({
      name: "Postarella",
      guildId: "999",
      channelId: "555",
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://discord.com/api/v10/webhooks/111/tok-en_123");
    expect(init?.method).toBe("GET");
  });

  it("reports a deleted webhook without showing the URL", async () => {
    stubFetch(new Response("{}", { status: 404 }));
    const error = await verifyDiscordWebhook(CREDENTIALS).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PublishError);
    expect((error as PublishError).credentialsRejected).toBe(true);
    expect((error as PublishError).message).not.toContain("tok-en_123");
  });
});

describe("publishing", () => {
  it("posts text that mentions nobody and links to the message", async () => {
    const fetchMock = stubFetch(Response.json({ id: "777", channel_id: "555" }));
    const result = await publishToDiscord({ ...JOB, text: "Hi @everyone" }, CREDENTIALS);

    expect(result).toEqual({
      remoteId: "777",
      url: "https://discord.com/channels/999/555/777",
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://discord.com/api/v10/webhooks/111/tok-en_123?wait=true");
    const payload = JSON.parse((init?.body as FormData).get("payload_json") as string);
    expect(payload).toEqual({
      content: "Hi @everyone",
      allowed_mentions: { parse: [] },
      attachments: [],
    });
  });

  it("sends every image in one request, each with its alt text", async () => {
    const fetchMock = stubFetch(Response.json({ id: "777", channel_id: "555" }));
    const media = [testMedia("image/png", "A cat"), testMedia("image/jpeg", "")];
    await publishToDiscord({ ...JOB, text: "", media }, CREDENTIALS);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const form = fetchMock.mock.calls[0]![1]?.body as FormData;
    const payload = JSON.parse(form.get("payload_json") as string);
    expect(payload.content).toBeUndefined();
    expect(payload.attachments).toEqual([
      { id: 0, filename: "image-1.png", description: "A cat" },
      { id: 1, filename: "image-2.jpg" },
    ]);
    expect((form.get("files[0]") as File).name).toBe("image-1.png");
    expect((form.get("files[1]") as File).name).toBe("image-2.jpg");
  });

  it("marks the connection broken when the webhook is gone", async () => {
    stubFetch(new Response("{}", { status: 404 }));
    const error = await publishToDiscord(JOB, CREDENTIALS).catch((caught: unknown) => caught);
    expect((error as PublishError).credentialsRejected).toBe(true);
  });

  it("does not retry when rate limited", async () => {
    const fetchMock = stubFetch(new Response("{}", { status: 429 }));
    const error = await publishToDiscord(JOB, CREDENTIALS).catch((caught: unknown) => caught);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((error as PublishError).credentialsRejected).toBe(false);
    expect((error as PublishError).message).toMatch(/rate limiting/);
  });

  it("hides the webhook URL when Discord cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new Error("tok-en_123")));
    const error = await publishToDiscord(JOB, CREDENTIALS).catch((caught: unknown) => caught);
    expect((error as PublishError).message).not.toContain("tok-en_123");
  });
});

describe("Discord limits", () => {
  it("allows 2000 characters", () => {
    expect(checkText("discord", "a".repeat(2000))).toBeNull();
    expect(checkText("discord", "a".repeat(2001))).toMatch(/allows 2000 characters/);
  });

  it("caps images at 8 MiB and alt text at 1024 characters", () => {
    const eightMiB = 8 * 1024 * 1024;
    const image = { mime: "image/png", bytes: eightMiB, altText: "a".repeat(1024) };
    expect(checkMedia("discord", [image])).toBeNull();
    expect(checkMedia("discord", [{ ...image, bytes: eightMiB + 1 }])).toMatch(/up to 8.0 MB/);
    expect(checkMedia("discord", [{ ...image, altText: "a".repeat(1025) }])).toMatch(/allows 1024/);
  });
});
