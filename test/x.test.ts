import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { publishToX } from "../server/adapters/x.ts";
import { PublishError } from "../server/adapters/types.ts";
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
    expect(hasXLink("No links here")).toBe(false);
  });
});

describe("publishing to X", () => {
  const credentials = { accessToken: "token-1" };
  const job = { text: "Hello X", media: [], idempotencyKey: "d1" };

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
