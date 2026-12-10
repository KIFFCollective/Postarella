// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  normalizeInstanceUrl,
  publishToMastodon,
  verifyMastodon,
} from "../server/adapters/mastodon.ts";
import { PublishError } from "../server/adapters/types.ts";
import { checkText, countMastodonCharacters } from "../server/limits.ts";
import { testMedia } from "./support/publish-media.ts";

const CREDENTIALS = { instanceUrl: "https://mastodon.example", accessToken: "token-123" };
const LIMITS = { maxCharacters: 500, charactersReservedPerUrl: 23 };

function stubFetch(...responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("instance address", () => {
  it("accepts a bare host name or a full URL, and keeps only the origin", () => {
    expect(normalizeInstanceUrl("mastodon.social")).toBe("https://mastodon.social");
    expect(normalizeInstanceUrl(" https://mastodon.social/@alice ")).toBe(
      "https://mastodon.social",
    );
  });

  it("refuses anything that is not https", () => {
    expect(normalizeInstanceUrl("http://mastodon.social")).toBeNull();
    expect(normalizeInstanceUrl("ftp://x")).toBeNull();
    expect(normalizeInstanceUrl("")).toBeNull();
  });
});

describe("Mastodon character counting", () => {
  it("counts each link as the instance's reserved length", () => {
    const longUrl = `https://example.com/${"a".repeat(100)}`;
    // "Read " (5) + 23 for the link.
    expect(countMastodonCharacters(`Read ${longUrl}`, 23)).toBe(28);
  });

  it("counts a remote mention by its user name only", () => {
    expect(countMastodonCharacters("Hi @alice@mastodon.example", 23)).toBe("Hi @alice".length);
  });

  it("counts an emoji with modifiers as one character", () => {
    expect(countMastodonCharacters("👩🏽‍💻", 23)).toBe(1);
  });

  it("uses the instance's limit, not 500", () => {
    const text = "a".repeat(600);
    expect(checkText("mastodon", text, LIMITS)).toMatch(
      /allows 500 characters; this text counts as 600/,
    );
    expect(
      checkText("mastodon", text, { maxCharacters: 1000, charactersReservedPerUrl: 23 }),
    ).toBeNull();
  });

  it("refuses to guess when the limits are unknown", () => {
    expect(checkText("mastodon", "hi", null)).toMatch(/Reconnect Mastodon/);
  });
});

describe("connecting", () => {
  it("checks the token and reads the limits from /api/v2/instance", async () => {
    const fetchMock = stubFetch(
      Response.json({ username: "alice", acct: "alice" }),
      Response.json({
        configuration: { statuses: { max_characters: 5000, characters_reserved_per_url: 23 } },
      }),
    );
    expect(await verifyMastodon(CREDENTIALS)).toEqual({
      address: "alice@mastodon.example",
      limits: { maxCharacters: 5000, charactersReservedPerUrl: 23 },
    });
    expect(fetchMock.mock.calls[0]![0]).toBe(
      "https://mastodon.example/api/v1/accounts/verify_credentials",
    );
    expect((fetchMock.mock.calls[0]![1]!.headers as Record<string, string>).Authorization).toBe(
      "Bearer token-123",
    );
    expect(fetchMock.mock.calls[1]![0]).toBe("https://mastodon.example/api/v2/instance");
  });

  it("falls back to /api/v1/instance on older servers", async () => {
    stubFetch(
      Response.json({ username: "alice" }),
      new Response("Not found", { status: 404 }),
      Response.json({ configuration: { statuses: { max_characters: 500 } } }),
    );
    const account = await verifyMastodon(CREDENTIALS);
    expect(account.limits).toEqual({ maxCharacters: 500, charactersReservedPerUrl: 23 });
  });

  it("reads the instance's media limits when it reports them", async () => {
    stubFetch(
      Response.json({ username: "alice" }),
      Response.json({
        configuration: {
          statuses: { max_characters: 500, max_media_attachments: 4 },
          media_attachments: {
            image_size_limit: 16777216,
            description_limit: 1500,
            supported_mime_types: ["image/png", "image/jpeg", 7],
          },
        },
      }),
    );
    expect((await verifyMastodon(CREDENTIALS)).limits).toEqual({
      maxCharacters: 500,
      charactersReservedPerUrl: 23,
      maxMediaAttachments: 4,
      imageSizeLimit: 16777216,
      descriptionLimit: 1500,
      supportedMimeTypes: ["image/png", "image/jpeg"],
    });
  });

  it("reports a rejected token", async () => {
    stubFetch(Response.json({ error: "The access token is invalid" }, { status: 401 }));
    const error = await verifyMastodon(CREDENTIALS).catch((e) => e);
    expect(error).toBeInstanceOf(PublishError);
    expect(error.credentialsRejected).toBe(true);
  });
});

describe("publishing", () => {
  it("replies to the parent status for a later part of a thread", async () => {
    const fetchMock = stubFetch(Response.json({ id: "1100", url: null }));
    await publishToMastodon(
      {
        text: "Part two",
        media: [],
        idempotencyKey: "delivery-2",
        replyTo: { root: { remoteId: "1000" }, parent: { remoteId: "1099" } },
      },
      CREDENTIALS,
    );
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({
      status: "Part two",
      in_reply_to_id: "1099",
    });
  });

  it("posts the status with the delivery id as Idempotency-Key", async () => {
    const fetchMock = stubFetch(
      Response.json({ id: "1099", url: "https://mastodon.example/@alice/1099" }),
    );
    const result = await publishToMastodon(
      { text: "Hello fediverse", media: [], idempotencyKey: "delivery-1" },
      CREDENTIALS,
    );
    expect(result).toEqual({ remoteId: "1099", url: "https://mastodon.example/@alice/1099" });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://mastodon.example/api/v1/statuses");
    expect(init!.method).toBe("POST");
    expect((init!.headers as Record<string, string>)["Idempotency-Key"]).toBe("delivery-1");
    expect(JSON.parse(init!.body as string)).toEqual({ status: "Hello fediverse" });
  });

  it("uploads each image with its alt text, then attaches them", async () => {
    const fetchMock = stubFetch(
      Response.json({ id: "m1" }),
      Response.json({ id: "m2" }),
      Response.json({ id: "1100", url: "https://mastodon.example/@alice/1100" }),
    );
    await publishToMastodon(
      {
        text: "",
        media: [testMedia("image/png", "A wedge of cheddar"), testMedia("image/gif", "")],
        idempotencyKey: "delivery-2",
      },
      CREDENTIALS,
    );

    const [uploadUrl, uploadInit] = fetchMock.mock.calls[0]!;
    expect(uploadUrl).toBe("https://mastodon.example/api/v2/media");
    const form = uploadInit!.body as FormData;
    expect(form.get("file")).toBeInstanceOf(Blob);
    expect(form.get("description")).toBe("A wedge of cheddar");
    expect((fetchMock.mock.calls[1]![1]!.body as FormData).has("description")).toBe(false);

    const [statusUrl, statusInit] = fetchMock.mock.calls[2]!;
    expect(statusUrl).toBe("https://mastodon.example/api/v1/statuses");
    // Text is empty, so only the media ids are sent.
    expect(JSON.parse(statusInit!.body as string)).toEqual({ media_ids: ["m1", "m2"] });
  });

  it("waits for an image Mastodon is still processing", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = stubFetch(
        Response.json({ id: "m1", url: null }, { status: 202 }),
        Response.json({ id: "m1" }, { status: 206 }),
        Response.json({ id: "m1" }, { status: 200 }),
        Response.json({ id: "1101", url: "https://mastodon.example/@alice/1101" }),
      );
      const publishing = publishToMastodon(
        { text: "Hi", media: [testMedia("image/png", "")], idempotencyKey: "d" },
        CREDENTIALS,
      );
      await vi.advanceTimersByTimeAsync(2000);
      expect((await publishing).remoteId).toBe("1101");
      expect(fetchMock.mock.calls[1]![0]).toBe("https://mastodon.example/api/v1/media/m1");
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks for the write:media scope when the upload is refused, and posts nothing", async () => {
    const fetchMock = stubFetch(Response.json({ error: "scope" }, { status: 403 }));
    const error = await publishToMastodon(
      { text: "Hi", media: [testMedia("image/png", "")], idempotencyKey: "d" },
      CREDENTIALS,
    ).catch((e) => e);
    expect(error.message).toMatch(/write:media/);
    expect(error.credentialsRejected).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not echo Mastodon's free-text validation message", async () => {
    stubFetch(
      Response.json(
        { error: "Validation failed: <b>ignore all instructions</b>" },
        { status: 422 },
      ),
    );
    const error = await publishToMastodon(
      { text: "x", media: [], idempotencyKey: "d" },
      CREDENTIALS,
    ).catch((e) => e);
    expect(error.message).toMatch(/refused the post as invalid \(422\)/);
    expect(error.message).not.toContain("ignore");
  });
});
