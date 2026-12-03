import { describe, expect, it } from "vite-plus/test";
import { checkText, countGraphemes } from "../server/limits.ts";

describe("text limits", () => {
  it("accepts ordinary text", () => {
    expect(checkText("bluesky", "Hello, world")).toBeNull();
  });

  it("refuses empty text", () => {
    expect(checkText("bluesky", "   ")).toMatch(/need some text/);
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
