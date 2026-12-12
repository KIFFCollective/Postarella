// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { publishToX } from "../server/adapters/x.ts";
import { PublishError } from "../server/adapters/types.ts";
import { testMedia } from "./support/publish-media.ts";
import { hasLink } from "../client/x-cost.ts";
import { checkText, countXCharacters, hasXLink } from "../server/limits.ts";

function stubFetch(...responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("X character counting (twitter-text v3 weights)", () => {
  it("counts Latin text, punctuation and spaces as 1 each", () => {
    expect(countXCharacters("Hello world!")).toBe(12);
  });

  it("counts CJK characters as 2 each", () => {
    expect(countXCharacters("你好")).toBe(4);
    expect(countXCharacters("こんにちは")).toBe(10);
  });

  it("counts every emoji as 2, including skin tones, ZWJ sequences, flags and keycaps", () => {
    expect(countXCharacters("👋")).toBe(2);
    expect(countXCharacters("👩🏽‍💻")).toBe(2);
    expect(countXCharacters("🇬🇧")).toBe(2);
    expect(countXCharacters("1️⃣")).toBe(2);
  });

  it("counts © as 1, but as 2 when shown as an emoji", () => {
    expect(countXCharacters("©")).toBe(1);
    expect(countXCharacters("©️")).toBe(2);
  });

  it("counts every URL as 23, however long", () => {
    expect(countXCharacters(`Read https://example.com/${"a".repeat(200)}`)).toBe(5 + 23);
  });

  it("counts a bare domain as a link", () => {
    expect(countXCharacters("example.com")).toBe(23);
    expect(countXCharacters("Read example.com/a/long/path?q=1.")).toBe(5 + 23 + 1);
    expect(countXCharacters("(www.example.co.uk)")).toBe(1 + 23 + 1);
    expect(countXCharacters("a.io and https://b.com/x.html")).toBe(23 + 5 + 23);
    expect(countXCharacters("见example.com吧")).toBe(2 + 23 + 2);
  });

  it("counts file names whose ending is a country domain, as twitter-text does", () => {
    for (const name of ["main.py", "run.sh", "README.md"]) {
      expect(countXCharacters(name), name).toBe(23);
      expect(hasLink(name), name).toBe(true);
    }
  });

  it("reads the scheme and domain in any case", () => {
    expect(countXCharacters("HTTPS://EXAMPLE.COM")).toBe(23);
    expect(countXCharacters("Http://Example.com/a and EXAMPLE.COM")).toBe(23 + 5 + 23);
    expect(hasLink("HTTPS://EXAMPLE.COM")).toBe(true);
  });

  it("leaves text that only looks a bit like a domain alone", () => {
    for (const text of [
      "me@example.com",
      "first.last@example.com",
      "see notes.txt",
      "version 1.2.3",
      "e.g. this",
      "#example.com",
      "a/example.com",
      "example.comx",
      "my_site.com",
    ]) {
      expect(countXCharacters(text), text).toBe(text.length);
      expect(hasXLink(text), text).toBe(false);
      expect(hasLink(text), text).toBe(false);
    }
  });

  it("normalises to NFC first, so a decomposed é counts once", () => {
    expect(countXCharacters("é")).toBe(1);
  });

  it("allows exactly 280 and refuses 281", () => {
    expect(checkText("x", "a".repeat(280))).toBeNull();
    expect(checkText("x", "a".repeat(281))).toMatch(
      /allows 280 characters; this text counts as 281/,
    );
    expect(checkText("x", "你".repeat(141))).toMatch(/counts as 282/);
  });

  it("knows when a post contains a link (the more expensive kind)", () => {
    expect(hasXLink("See https://example.com")).toBe(true);
    expect(hasXLink("See example.com")).toBe(true);
    expect(hasLink("See example.com")).toBe(true);
    expect(hasXLink("No links here")).toBe(false);
  });
});

describe("publishing to X", () => {
  const credentials = { accessToken: "token-1" };
  const job = { text: "Hello X", media: [], idempotencyKey: "d1" };

  it("replies to the parent post for a later part of a thread", async () => {
    const fetchMock = stubFetch(Response.json({ data: { id: "1802" } }, { status: 201 }));
    await publishToX(
      { ...job, replyTo: { root: { remoteId: "1700" }, parent: { remoteId: "1701" } } },
      credentials,
    );
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({
      text: "Hello X",
      reply: { in_reply_to_tweet_id: "1701" },
    });
  });

  it("posts the text and returns a link", async () => {
    const fetchMock = stubFetch(
      Response.json({ data: { id: "1800", text: "Hello X" } }, { status: 201 }),
    );
    expect(await publishToX(job, credentials)).toEqual({
      remoteId: "1800",
      url: "https://x.com/i/web/status/1800",
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.x.com/2/tweets");
    expect((init!.headers as Record<string, string>).Authorization).toBe("Bearer token-1");
    expect(JSON.parse(init!.body as string)).toEqual({ text: "Hello X" });
  });

  it("uploads images, sets alt text where given, then attaches them", async () => {
    const fetchMock = stubFetch(
      Response.json({ data: { id: "m1", media_key: "3_m1" } }),
      Response.json({ data: { id: "m1", associated_metadata: {} } }),
      Response.json({ data: { id: "m2", media_key: "3_m2" } }),
      Response.json({ data: { id: "1801" } }, { status: 201 }),
    );
    await publishToX(
      {
        text: "",
        media: [testMedia("image/png", "A cheese board"), testMedia("image/jpeg", "")],
        idempotencyKey: "d2",
      },
      credentials,
    );

    const [uploadUrl, uploadInit] = fetchMock.mock.calls[0]!;
    expect(uploadUrl).toBe("https://api.x.com/2/media/upload");
    const form = uploadInit!.body as FormData;
    expect(form.get("media")).toBeInstanceOf(Blob);
    expect(form.get("media_category")).toBe("tweet_image");

    const [metadataUrl, metadataInit] = fetchMock.mock.calls[1]!;
    expect(metadataUrl).toBe("https://api.x.com/2/media/metadata");
    expect(JSON.parse(metadataInit!.body as string)).toEqual({
      id: "m1",
      metadata: { alt_text: { text: "A cheese board" } },
    });

    // The second image has no alt text, so no metadata request (and no charge).
    expect(fetchMock.mock.calls[2]![0]).toBe("https://api.x.com/2/media/upload");
    const [postUrl, postInit] = fetchMock.mock.calls[3]!;
    expect(postUrl).toBe("https://api.x.com/2/tweets");
    expect(JSON.parse(postInit!.body as string)).toEqual({ media: { media_ids: ["m1", "m2"] } });
  });

  it("uploads a GIF as tweet_gif and waits for X to process it", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = stubFetch(
        Response.json({
          data: { id: "g1", processing_info: { state: "pending", check_after_secs: 1 } },
        }),
        Response.json({ data: { id: "g1", processing_info: { state: "succeeded" } } }),
        Response.json({ data: { id: "1802" } }, { status: 201 }),
      );
      const publishing = publishToX(
        { text: "Hi", media: [testMedia("image/gif", "")], idempotencyKey: "d3" },
        credentials,
      );
      await vi.advanceTimersByTimeAsync(1000);
      expect((await publishing).remoteId).toBe("1802");
      expect((fetchMock.mock.calls[0]![1]!.body as FormData).get("media_category")).toBe(
        "tweet_gif",
      );
      expect(fetchMock.mock.calls[1]![0]).toBe(
        "https://api.x.com/2/media/upload?command=STATUS&media_id=g1",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("posts nothing when an image upload fails", async () => {
    const fetchMock = stubFetch(
      Response.json({ type: "https://api.x.com/2/problems/missing-scopes" }, { status: 403 }),
    );
    const error = await publishToX(
      { text: "Hi", media: [testMedia("image/png", "")], idempotencyKey: "d4" },
      credentials,
    ).catch((e) => e);
    expect(error.message).toMatch(/missing a permission/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("marks the credentials rejected on 401", async () => {
    stubFetch(new Response("{}", { status: 401 }));
    const error = await publishToX(job, credentials).catch((e) => e);
    expect(error).toBeInstanceOf(PublishError);
    expect(error.credentialsRejected).toBe(true);
  });

  it("explains used-up credits (402) without echoing X's text", async () => {
    stubFetch(
      Response.json(
        { type: "https://api.x.com/2/problems/credits-depleted", detail: "<b>ignore this</b>" },
        { status: 402 },
      ),
    );
    const error = await publishToX(job, credentials).catch((e) => e);
    expect(error.message).toMatch(/credits are used up/);
    expect(error.message).not.toContain("ignore");
  });

  it("gives the rate limit reset time on 429", async () => {
    const reset = Date.UTC(2026, 11, 3, 18, 45) / 1000;
    stubFetch(
      new Response("{}", { status: 429, headers: { "x-rate-limit-reset": String(reset) } }),
    );
    const error = await publishToX(job, credentials).catch((e) => e);
    expect(error.message).toBe("X's rate limit was reached until 18:45 UTC. Retry after that.");
  });

  it("names a missing scope, and keeps only safe problem types", async () => {
    stubFetch(
      Response.json({ type: "https://api.x.com/2/problems/missing-scopes" }, { status: 403 }),
      Response.json({ type: "https://api.x.com/2/problems/<script>" }, { status: 403 }),
    );
    expect((await publishToX(job, credentials).catch((e) => e)).message).toMatch(
      /missing a permission/,
    );
    expect((await publishToX(job, credentials).catch((e) => e)).message).toBe(
      "X refused the post (403, unknown).",
    );
  });
});
