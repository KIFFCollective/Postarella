// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vite-plus/test";
import { checkMedia, checkText, countGraphemes } from "../server/limits.ts";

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
