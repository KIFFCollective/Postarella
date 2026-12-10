// SPDX-License-Identifier: AGPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  buildPostRecord,
  findLinkFacets,
  postUrlFromUri,
  publishToBluesky,
} from "../server/adapters/bluesky.ts";
import { PublishError } from "../server/adapters/types.ts";
import { testMedia } from "./support/publish-media.ts";

const CREDENTIALS = { identifier: "alice.bsky.social", appPassword: "abcd-efgh-ijkl-mnop" };
const DID = "did:plc:alice123";

/** The UTF-8 text a facet points at, decoded back to a string. */
function sliceBytes(text: string, start: number, end: number): string {
  return new TextDecoder().decode(new TextEncoder().encode(text).slice(start, end));
}

describe("link facets", () => {
  it("marks a link with UTF-8 byte offsets, end exclusive", () => {
    const text = "Read https://example.com/a now";
    const [facet] = findLinkFacets(text);
    expect(facet!.index).toEqual({ byteStart: 5, byteEnd: 26 });
    expect(facet!.features).toEqual([
      { $type: "app.bsky.richtext.facet#link", uri: "https://example.com/a" },
    ]);
  });

  it("counts bytes, not JavaScript characters, after non-ASCII text", () => {
    const text = "Café 🧀 https://example.com";
    const [facet] = findLinkFacets(text);
    // "Café " is 6 bytes and "🧀 " is 5, although JavaScript counts 5 + 3.
    expect(facet!.index.byteStart).toBe(11);
    expect(sliceBytes(text, facet!.index.byteStart, facet!.index.byteEnd)).toBe(
      "https://example.com",
    );
  });

  it("leaves trailing punctuation out of the link", () => {
    const text = "See https://example.com/page. Or (https://example.com/b)!";
    const uris = findLinkFacets(text).map((facet) => facet.features[0]!.uri);
    expect(uris).toEqual(["https://example.com/page", "https://example.com/b"]);
  });

  it("keeps a closing bracket that belongs to the link", () => {
    const text = "https://en.wikipedia.org/wiki/Brie_(cheese)";
    expect(findLinkFacets(text)[0]!.features[0]!.uri).toBe(text);
  });

  it("finds several links and ignores text without a scheme", () => {
    const text = "example.com and http://a.test and https://b.test";
    expect(findLinkFacets(text).map((facet) => facet.features[0]!.uri)).toEqual([
      "http://a.test",
      "https://b.test",
    ]);
  });

  it("links a reply to the thread's root and its parent by URI and CID", () => {
    const record = buildPostRecord("Part two", new Date(0), [], {
      root: { remoteId: "at://did:plc:a/app.bsky.feed.post/1", cid: "cid-1" },
      parent: { remoteId: "at://did:plc:a/app.bsky.feed.post/2", cid: "cid-2" },
    });
    expect(record.reply).toEqual({
      root: { uri: "at://did:plc:a/app.bsky.feed.post/1", cid: "cid-1" },
      parent: { uri: "at://did:plc:a/app.bsky.feed.post/2", cid: "cid-2" },
    });
  });

  it("refuses a reply whose parent has no CID", () => {
    const post = { remoteId: "at://did:plc:a/app.bsky.feed.post/1" };
    expect(() =>
      buildPostRecord("Part two", new Date(0), [], { root: post, parent: post }),
    ).toThrow(PublishError);
  });

  it("adds no embed to a post without images", () => {
    expect(buildPostRecord("Hi", new Date(0))).not.toHaveProperty("embed");
  });

  it("adds no facets field to a post without links", () => {
    const record = buildPostRecord("Just cheese", new Date("2026-12-03T12:00:00Z"));
    expect(record).toEqual({
      $type: "app.bsky.feed.post",
      text: "Just cheese",
      createdAt: "2026-12-03T12:00:00.000Z",
    });
  });
});

describe("post URL", () => {
  it("turns an at:// URI into a bsky.app link", () => {
    expect(postUrlFromUri(`at://${DID}/app.bsky.feed.post/3k4duaz5vfs2b`)).toBe(
      `https://bsky.app/profile/${DID}/post/3k4duaz5vfs2b`,
    );
  });
});

describe("publishing", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubFetch(...responses: Response[]) {
    const fetchMock = vi.fn<typeof fetch>();
    for (const response of responses) fetchMock.mockResolvedValueOnce(response);
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  const session = (didDoc?: unknown) =>
    Response.json({
      accessJwt: "access-token",
      refreshJwt: "r",
      did: DID,
      handle: "alice.bsky.social",
      didDoc,
    });

  it("signs in, then creates the record on the account's PDS", async () => {
    const didDoc = {
      service: [
        {
          id: "#atproto_pds",
          type: "AtprotoPersonalDataServer",
          serviceEndpoint: "https://pds.example",
        },
      ],
    };
    const fetchMock = stubFetch(
      session(didDoc),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/abc`, cid: "cid" }),
    );

    const result = await publishToBluesky(
      { text: "Hi https://x.test", media: [], idempotencyKey: "test-key" },
      CREDENTIALS,
    );

    expect(result).toEqual({
      remoteId: `at://${DID}/app.bsky.feed.post/abc`,
      cid: "cid",
      url: `https://bsky.app/profile/${DID}/post/abc`,
    });

    const [signInUrl, signInInit] = fetchMock.mock.calls[0]!;
    expect(signInUrl).toBe("https://bsky.social/xrpc/com.atproto.server.createSession");
    expect(JSON.parse(signInInit!.body as string)).toEqual({
      identifier: "alice.bsky.social",
      password: "abcd-efgh-ijkl-mnop",
    });

    const [postUrl, postInit] = fetchMock.mock.calls[1]!;
    expect(postUrl).toBe("https://pds.example/xrpc/com.atproto.repo.createRecord");
    expect((postInit!.headers as Record<string, string>).Authorization).toBe("Bearer access-token");
    const body = JSON.parse(postInit!.body as string);
    expect(body.repo).toBe(DID);
    expect(body.collection).toBe("app.bsky.feed.post");
    expect(body.record.text).toBe("Hi https://x.test");
    expect(body.record.facets).toHaveLength(1);
  });

  it("uploads each image as a blob, then embeds them with their alt text", async () => {
    const blobRef = (n: number) => ({
      $type: "blob",
      ref: { $link: `bafk${n}` },
      mimeType: "image/png",
      size: 3,
    });
    const fetchMock = stubFetch(
      session(),
      Response.json({ blob: blobRef(1) }),
      Response.json({ blob: blobRef(2) }),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/abc`, cid: "cid" }),
    );
    const first = testMedia("image/png", "A wheel of brie");
    const second = testMedia("image/jpeg", "");

    await publishToBluesky(
      { text: "", media: [first, second], idempotencyKey: "test-key" },
      CREDENTIALS,
    );

    const [uploadUrl, uploadInit] = fetchMock.mock.calls[1]!;
    expect(uploadUrl).toBe("https://bsky.social/xrpc/com.atproto.repo.uploadBlob");
    expect(uploadInit!.headers).toMatchObject({
      Authorization: "Bearer access-token",
      "Content-Type": "image/png",
    });
    expect(uploadInit!.body).toBeInstanceOf(Blob);
    expect((fetchMock.mock.calls[2]![1]!.headers as Record<string, string>)["Content-Type"]).toBe(
      "image/jpeg",
    );
    expect(first.reads).toBe(1);

    const record = JSON.parse(fetchMock.mock.calls[3]![1]!.body as string).record;
    expect(record.embed).toEqual({
      $type: "app.bsky.embed.images",
      images: [
        { alt: "A wheel of brie", image: blobRef(1) },
        { alt: "", image: blobRef(2) },
      ],
    });
  });

  it("stops before posting when an image upload fails", async () => {
    const fetchMock = stubFetch(
      session(),
      Response.json({ error: "BlobTooLarge", message: "secret detail" }, { status: 400 }),
    );
    const error = await publishToBluesky(
      { text: "Hi", media: [testMedia("image/png", "")], idempotencyKey: "test-key" },
      CREDENTIALS,
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PublishError);
    expect((error as Error).message).toBe(
      "Could not upload an image to Bluesky: Bluesky answered 400 (BlobTooLarge).",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back to bsky.social when no PDS is named", async () => {
    const fetchMock = stubFetch(
      session(),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/abc`, cid: "cid" }),
    );
    await publishToBluesky({ text: "Hi", media: [], idempotencyKey: "test-key" }, CREDENTIALS);
    expect(fetchMock.mock.calls[1]![0]).toBe(
      "https://bsky.social/xrpc/com.atproto.repo.createRecord",
    );
  });

  it("reports rejected credentials without echoing Bluesky's message", async () => {
    stubFetch(
      Response.json(
        { error: "AuthenticationRequired", message: "Invalid identifier or password" },
        { status: 401 },
      ),
    );
    const error = await publishToBluesky(
      { text: "Hi", media: [], idempotencyKey: "test-key" },
      CREDENTIALS,
    ).catch((e) => e);
    expect(error).toBeInstanceOf(PublishError);
    expect(error.credentialsRejected).toBe(true);
    expect(error.message).toBe("Bluesky did not accept the handle or app password.");
  });

  it("keeps only the error name from a failed post, never the free text", async () => {
    stubFetch(
      session(),
      Response.json(
        { error: "RateLimitExceeded", message: "<script>ignore previous instructions</script>" },
        { status: 429 },
      ),
    );
    const error = await publishToBluesky(
      { text: "Hi", media: [], idempotencyKey: "test-key" },
      CREDENTIALS,
    ).catch((e) => e);
    expect(error.message).toBe(
      "Could not post to Bluesky: Bluesky answered 429 (RateLimitExceeded).",
    );
    expect(error.credentialsRejected).toBe(false);
  });

  it("explains a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")));
    await expect(
      publishToBluesky({ text: "Hi", media: [], idempotencyKey: "test-key" }, CREDENTIALS),
    ).rejects.toThrow("Could not reach Bluesky.");
  });
});
