// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vite-plus/test";
import {
  checkMedia,
  checkText,
  countGraphemes,
  countMastodonCharacters,
  countXCharacters,
  MAX_IMAGES_PER_POST,
} from "../server/limits.ts";

describe("text limits", () => {
  it("accepts ordinary text", () => {
    expect(checkText("bluesky", "Hello, world")).toBeNull();
  });

  it("refuses empty text", () => {
    expect(checkText("bluesky", "   ")).toMatch(/need some text or an image/);
    expect(checkText("bluesky", "   ", null, true)).toBeNull();
  });

  it("allows exactly 300 graphemes on Bluesky and refuses 301", () => {
    expect(checkText("bluesky", "a".repeat(300))).toBeNull();
    expect(checkText("bluesky", "a".repeat(301))).toMatch(/300 characters; this text has 301/);
  });

  it("counts an emoji with modifiers as one character", () => {
    expect(countGraphemes("👩🏽‍💻")).toBe(1);
    expect(checkText("bluesky", "👩🏽‍💻".repeat(300))).toMatch(/3000 bytes/);
  });

  it("checks the byte limit separately from the character limit", () => {
    // 250 emoji of 15 bytes each: under 300 characters, over 3000 bytes.
    expect(checkText("bluesky", "👩🏽‍💻".repeat(250))).toMatch(/3000 bytes/);
    expect(checkText("bluesky", "👩🏽‍💻".repeat(200))).toBeNull();
  });
});

describe("media limits", () => {
  const png = (bytes: number, altText = "") => ({ mime: "image/png", bytes, altText });
  const gif = { mime: "image/gif", bytes: 1000, altText: "" };

  it("accepts no images anywhere", () => {
    expect(checkMedia("bluesky", [])).toBeNull();
  });

  it("allows 4 images and refuses 5", () => {
    expect(checkMedia("bluesky", [png(1), png(1), png(1), png(1)])).toBeNull();
    expect(checkMedia("x", [png(1), png(1), png(1), png(1), png(1)])).toMatch(/at most 4/);
  });

  it("refuses Bluesky images over 2,000,000 bytes, without offering to shrink them", () => {
    expect(checkMedia("bluesky", [png(2_000_000)])).toBeNull();
    expect(checkMedia("bluesky", [png(2_000_001)])).toMatch(/Image 1 .* does not shrink/);
  });

  it("applies X's 5 MB image limit, 1000 character alt text and GIF-alone rule", () => {
    expect(checkMedia("x", [png(5 * 1024 * 1024, "a".repeat(1000))])).toBeNull();
    expect(checkMedia("x", [png(5 * 1024 * 1024 + 1)])).toMatch(/X allows up to 5.0 MB/);
    expect(checkMedia("x", [png(1, "a".repeat(1001))])).toMatch(/1001 characters; X allows 1000/);
    expect(checkMedia("x", [gif])).toBeNull();
    expect(checkMedia("x", [gif, png(1)])).toMatch(/GIF on its own/);
  });

  it("uses the Mastodon instance's own limits", () => {
    const limits = {
      maxCharacters: 500,
      charactersReservedPerUrl: 23,
      maxMediaAttachments: 2,
      imageSizeLimit: 1000,
      descriptionLimit: 10,
      supportedMimeTypes: ["image/png"],
    };
    expect(checkMedia("mastodon", [png(1000, "a".repeat(10))], limits)).toBeNull();
    expect(checkMedia("mastodon", [png(1), png(1), png(1)], limits)).toMatch(/allows 2 images/);
    expect(checkMedia("mastodon", [png(1001)], limits)).toMatch(/Image 1/);
    expect(checkMedia("mastodon", [png(1, "a".repeat(11))], limits)).toMatch(/allows 10/);
    expect(checkMedia("mastodon", [gif], limits)).toMatch(/does not accept image\/gif/);
  });

  it("falls back to mastodon.social's limits for a connection saved before M4", () => {
    const old = { maxCharacters: 500, charactersReservedPerUrl: 23 };
    expect(checkMedia("mastodon", [png(16 * 1024 * 1024, "a".repeat(1500))], old)).toBeNull();
    expect(checkMedia("mastodon", [png(1, "a".repeat(1501))], old)).toMatch(/allows 1500/);
  });
});

describe("MAX_IMAGES_PER_POST", () => {
  it("is 4", () => {
    expect(MAX_IMAGES_PER_POST).toBe(4);
  });
});

describe("countXCharacters (X weighted counter)", () => {
  it("counts plain ASCII as 1 per character", () => {
    expect(countXCharacters("Hello, world!")).toBe(13);
  });

  it("counts characters outside the light ranges as 2", () => {
    // Chinese characters are outside the [0x0000, 0x10ff] light range
    expect(countXCharacters("中")).toBe(2);
    // Hangul (U+1100+) is outside the light range
    expect(countXCharacters("\u1100")).toBe(2);
    // Arabic (U+0600+) is inside [0x0000, 0x10ff] so it counts as 1
    // Use a character beyond 0x10ff to guarantee weight 2
    expect(countXCharacters("\u1E00")).toBe(2);
  });

  it("counts emoji as 2", () => {
    expect(countXCharacters("😀")).toBe(2);
    expect(countXCharacters("👩🏽‍💻")).toBe(2);
  });

  it("counts every URL as 23 characters regardless of length", () => {
    expect(countXCharacters("https://a.com")).toBe(23);
    expect(countXCharacters("https://example.com/path?q=1")).toBe(23);
  });

  it("produces the same count after NFC normalisation (composed vs decomposed)", () => {
    // Decomposed: e + combining acute (U+0065 U+0301)
    const decomposed = "caf\u0065\u0301";
    // Composed: e with acute (U+00E9)
    const composed = "caf\u00e9";
    expect(countXCharacters(decomposed)).toBe(countXCharacters(composed));
  });

  it("accepts exactly 280 weighted characters and refuses 281", () => {
    // 280 plain ASCII = 280 weighted
    expect(checkText("x", "a".repeat(280))).toBeNull();
    // 279 ASCII + 1 non-light (counts as 2) = 281
    expect(checkText("x", "a".repeat(279) + "中")).toMatch(
      /allows 280 characters; this text counts as 281/,
    );
  });
});

describe("countMastodonCharacters", () => {
  it("counts a URL as charactersReservedPerUrl", () => {
    expect(countMastodonCharacters("https://example.com", 23)).toBe(23);
    expect(countMastodonCharacters("https://example.com", 20)).toBe(20);
  });

  it("shortens a remote mention @user@host to @user", () => {
    expect(countMastodonCharacters("@user@host.tld", 23)).toBe(5);
  });

  it("counts emoji and combined graphemes as one character", () => {
    expect(countMastodonCharacters("👩🏽‍💻", 23)).toBe(1);
  });
});
