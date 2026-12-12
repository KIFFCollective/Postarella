// SPDX-License-Identifier: AGPL-3.0-or-later
import { deliveries, posts } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Database } from "../server/database.ts";
import {
  deleteMedia,
  findMedia,
  listMedia,
  mediaForPublishing,
  saveImage,
  setAltText,
  uploadMediaFromUrl,
} from "../server/services/media.ts";
import { createTestDatabase } from "./support/database.ts";
import { createTestMediaStore, TEST_IMAGES } from "./support/media-store.ts";

let database: Database;
let test: ReturnType<typeof createTestMediaStore>;

beforeEach(() => {
  database = createTestDatabase();
  test = createTestMediaStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("saveImage", () => {
  it("stores the file under a server-chosen key with the type from its bytes", async () => {
    const saved = await saveImage(database, test.store, {
      data: TEST_IMAGES.png,
      altText: "  A wheel of cheese  ",
    });
    expect(saved).toMatchObject({ mime: "image/png", bytes: 12, altText: "A wheel of cheese" });
    expect([...test.files.keys()]).toEqual([`media/${saved.id}`]);
    expect(test.files.get(`media/${saved.id}`)!.contentType).toBe("image/png");
    expect(await listMedia(database)).toEqual([saved]);
  });

  it("refuses files that are not accepted images", async () => {
    const svg = new TextEncoder().encode("<svg onload=alert(1)>");
    await expect(saveImage(database, test.store, { data: svg })).rejects.toThrow(
      "Only JPEG, PNG, GIF and WebP",
    );
    await expect(saveImage(database, test.store, { data: new Uint8Array() })).rejects.toThrow(
      "empty",
    );
    expect(test.files.size).toBe(0);
  });

  it("refuses alt text over the limit", async () => {
    await expect(
      saveImage(database, test.store, { data: TEST_IMAGES.png, altText: "a".repeat(2001) }),
    ).rejects.toThrow("at most 2000");
  });
});

describe("uploadMediaFromUrl", () => {
  it("fetches through the safe fetcher and stores the image", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(TEST_IMAGES.jpeg, { headers: { "Content-Type": "image/jpeg" } }),
        ),
    );
    const saved = await uploadMediaFromUrl(
      database,
      test.store,
      "https://example.org/a.jpg",
      "Alt",
    );
    expect(saved).toMatchObject({ mime: "image/jpeg", altText: "Alt" });
  });

  it("refuses a private URL without fetching", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      uploadMediaFromUrl(database, test.store, "https://10.0.0.1/a.png"),
    ).rejects.toThrow("IP address");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("media records", () => {
  it("finds media in the order asked and refuses unknown ids", async () => {
    const first = await saveImage(database, test.store, { data: TEST_IMAGES.png });
    const second = await saveImage(database, test.store, { data: TEST_IMAGES.gif });
    expect((await findMedia(database, [second.id, first.id])).map((m) => m.id)).toEqual([
      second.id,
      first.id,
    ]);
    await expect(findMedia(database, ["nope"])).rejects.toThrow("No image has the id nope");
  });

  it("updates alt text", async () => {
    const saved = await saveImage(database, test.store, { data: TEST_IMAGES.png });
    expect((await setAltText(database, saved.id, "New")).altText).toBe("New");
    await expect(setAltText(database, "nope", "x")).rejects.toThrow("No image");
  });

  it("reads files lazily for publishing", async () => {
    const saved = await saveImage(database, test.store, { data: TEST_IMAGES.png, altText: "A" });
    const [item] = await mediaForPublishing(database, test.store, [saved.id]);
    expect(item).toMatchObject({ mime: "image/png", altText: "A", bytes: 12 });
    expect(new Uint8Array(await (await item!.read()).arrayBuffer())).toEqual(TEST_IMAGES.png);
  });

  it("deletes an unused image, but not one a pending post still needs", async () => {
    const used = await saveImage(database, test.store, { data: TEST_IMAGES.png });
    const unused = await saveImage(database, test.store, { data: TEST_IMAGES.gif });
    const now = new Date().toISOString();
    await database.insert(posts).values({
      id: "p1",
      body: "Hi",
      mediaIds: JSON.stringify([used.id]),
      createdAt: now,
    });
    await database.insert(deliveries).values({
      id: "d1",
      postId: "p1",
      network: "bluesky",
      scheduledAt: now,
      status: "pending",
      updatedAt: now,
    });

    await expect(deleteMedia(database, test.store, used.id)).rejects.toThrow("not been sent");
    await deleteMedia(database, test.store, unused.id);
    expect((await listMedia(database)).map((m) => m.id)).toEqual([used.id]);
    expect(test.files.has(`media/${unused.id}`)).toBe(false);
  });
});
