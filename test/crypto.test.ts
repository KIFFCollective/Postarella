// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vite-plus/test";
import { decryptText, encryptText } from "../server/crypto.ts";

const KEY = "0123456789abcdef".repeat(4);
const OTHER_KEY = "fedcba9876543210".repeat(4);

describe("credential encryption", () => {
  it("decrypts what it encrypted", async () => {
    const stored = await encryptText('{"appPassword":"abcd-efgh"}', KEY, "bluesky");
    expect(await decryptText(stored, KEY, "bluesky")).toBe('{"appPassword":"abcd-efgh"}');
  });

  it("does not store the plaintext", async () => {
    const stored = await encryptText("secret-value", KEY, "bluesky");
    expect(stored).not.toContain("secret-value");
    expect(stored.startsWith("v1.")).toBe(true);
  });

  it("uses a new IV every time", async () => {
    const first = await encryptText("same", KEY, "bluesky");
    const second = await encryptText("same", KEY, "bluesky");
    expect(first).not.toBe(second);
  });

  it("refuses a different key", async () => {
    const stored = await encryptText("value", KEY, "bluesky");
    await expect(decryptText(stored, OTHER_KEY, "bluesky")).rejects.toThrow();
  });

  it("refuses a different context, so values cannot move between rows", async () => {
    const stored = await encryptText("value", KEY, "bluesky");
    await expect(decryptText(stored, KEY, "mastodon")).rejects.toThrow();
  });

  it("refuses changed ciphertext", async () => {
    const stored = await encryptText("value", KEY, "bluesky");
    const [version, iv, data] = stored.split(".");
    const flipped = (data![0] === "A" ? "B" : "A") + data!.slice(1);
    await expect(decryptText(`${version}.${iv}.${flipped}`, KEY, "bluesky")).rejects.toThrow();
  });

  it("refuses a key of the wrong size", async () => {
    await expect(encryptText("value", "abcd", "bluesky")).rejects.toThrow(/64 lowercase hex/);
  });
});
