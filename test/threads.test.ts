// SPDX-License-Identifier: AGPL-3.0-or-later
// Threads (M6): a post with replies. Each part goes to each network as its own
// delivery, and a network's part k+1 waits until its part k is sent. Fetch is
// stubbed so no test talks to a real network.

import { deliveries } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { and, eq } from "void/db";
import type { Database } from "../server/database.ts";
import { connectBluesky, connectMastodon } from "../server/services/connections.ts";
import {
  cancelPost,
  credentialSource,
  dispatchDelivery,
  findDueDeliveries,
  findDueDeliveryIds,
  retryFailed,
} from "../server/services/deliveries.ts";
import { saveImage } from "../server/services/media.ts";
import {
  costWarnings,
  getPost,
  listQueue,
  schedulePost,
  X_COST_WARNING,
} from "../server/services/posts.ts";
import { createTestDatabase } from "./support/database.ts";
import { createTestMediaStore, TEST_IMAGES } from "./support/media-store.ts";

const KEY = "0123456789abcdef".repeat(4);
const NOW = new Date("2026-12-08T12:00:00Z");
const LATER = new Date(NOW.getTime() + 60_000);
const DID = "did:plc:alice123";

let database: Database;
const { store } = createTestMediaStore();

function stubFetch(...responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function blueskySession() {
  return Response.json({ accessJwt: "token", refreshJwt: "r", did: DID, handle: "alice.test" });
}

async function connectBoth() {
  stubFetch(blueskySession());
  await connectBluesky(database, { identifier: "alice.test", appPassword: "p" }, KEY, NOW);
  stubFetch(
    Response.json({ username: "alice" }),
    Response.json({
      configuration: { statuses: { max_characters: 500, characters_reserved_per_url: 23 } },
    }),
  );
  await connectMastodon(
    database,
    { instanceUrl: "mastodon.example", accessToken: "token" },
    KEY,
    NOW,
  );
}

/** A two-part thread to Bluesky and Mastodon: the link is only in part 2. */
async function scheduleThread() {
  return schedulePost(
    database,
    {
      text: "A new cheese arrived.",
      networks: ["bluesky", "mastodon"],
      replies: [{ text: "Read more: https://example.com/cheese" }],
    },
    NOW,
  );
}

function deliveryFor(
  post: Awaited<ReturnType<typeof scheduleThread>>,
  network: string,
  part: number,
) {
  return post.deliveries.find((d) => d.network === network && d.part === part)!;
}

function send(id: string, now = NOW) {
  return dispatchDelivery(database, store, id, credentialSource(database, KEY), now);
}

async function statusOf(id: string) {
  const [row] = await database.select().from(deliveries).where(eq(deliveries.id, id));
  return row!;
}

beforeEach(() => {
  database = createTestDatabase();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("scheduling a thread", () => {
  it("creates one delivery per network per part, and returns the replies", async () => {
    await connectBoth();
    const post = await scheduleThread();
    expect(post.replies).toEqual([
      { part: 2, text: "Read more: https://example.com/cheese", media: [] },
    ]);
    expect(post.deliveries.map((d) => [d.part, d.network, d.status, d.waitingForPart])).toEqual([
      [1, "bluesky", "pending", null],
      [1, "mastodon", "pending", null],
      [2, "bluesky", "pending", 1],
      [2, "mastodon", "pending", 1],
    ]);
  });

  it("checks every part, names the part that is too long, and writes nothing", async () => {
    await connectBoth();
    await expect(
      schedulePost(
        database,
        { text: "Short", networks: ["bluesky"], replies: [{ text: "a".repeat(301) }] },
        NOW,
      ),
    ).rejects.toThrow("Part 2: Bluesky allows 300");
    expect((await listQueue(database)).upcoming).toEqual([]);
  });

  it("keeps per-network text and images per part", async () => {
    await connectBoth();
    const image = await saveImage(database, store, {
      data: TEST_IMAGES.png,
      altText: "A wheel of cheese",
    });
    const post = await schedulePost(
      database,
      {
        text: "One",
        networks: ["bluesky", "mastodon"],
        replies: [
          { text: "Two", text_overrides: { mastodon: "Two, longer" }, media_ids: [image.id] },
        ],
      },
      NOW,
    );
    expect(post.media).toEqual([]);
    expect(post.replies[0]!.media.map((m) => m.id)).toEqual([image.id]);
    expect(deliveryFor(post, "mastodon", 2).textOverride).toBe("Two, longer");
    expect(deliveryFor(post, "bluesky", 2).textOverride).toBeNull();
  });

  it("warns about X's link price when only a reply has the link", () => {
    expect(
      costWarnings({ text: "No link", networks: ["x"], replies: [{ text: "https://a.test" }] }),
    ).toEqual([X_COST_WARNING]);
  });
});

describe("sending a thread in order", () => {
  it("holds part 2 until part 1 is sent, then replies to it on each network", async () => {
    await connectBoth();
    const post = await scheduleThread();
    const due = await findDueDeliveryIds(database, 10, NOW);
    expect(due.sort()).toEqual(
      [deliveryFor(post, "bluesky", 1).id, deliveryFor(post, "mastodon", 1).id].sort(),
    );

    // Part 2 called directly before part 1 is sent is skipped, not claimed.
    expect(await send(deliveryFor(post, "bluesky", 2).id)).toBe("skipped");
    expect((await statusOf(deliveryFor(post, "bluesky", 2).id)).status).toBe("pending");

    stubFetch(
      blueskySession(),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/one`, cid: "cid-one" }),
    );
    expect(await send(deliveryFor(post, "bluesky", 1).id)).toBe("sent");
    expect((await statusOf(deliveryFor(post, "bluesky", 1).id)).remoteCid).toBe("cid-one");
    stubFetch(Response.json({ id: "100", url: "https://mastodon.example/@alice/100" }));
    expect(await send(deliveryFor(post, "mastodon", 1).id)).toBe("sent");

    expect((await findDueDeliveryIds(database, 10, NOW)).sort()).toEqual(
      [deliveryFor(post, "bluesky", 2).id, deliveryFor(post, "mastodon", 2).id].sort(),
    );

    const blueskyFetch = stubFetch(
      blueskySession(),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/two`, cid: "cid-two" }),
    );
    expect(await send(deliveryFor(post, "bluesky", 2).id)).toBe("sent");
    const record = JSON.parse(blueskyFetch.mock.calls[1]![1]!.body as string).record;
    expect(record.text).toBe("Read more: https://example.com/cheese");
    expect(record.reply).toEqual({
      root: { uri: `at://${DID}/app.bsky.feed.post/one`, cid: "cid-one" },
      parent: { uri: `at://${DID}/app.bsky.feed.post/one`, cid: "cid-one" },
    });

    const mastodonFetch = stubFetch(Response.json({ id: "101", url: null }));
    expect(await send(deliveryFor(post, "mastodon", 2).id)).toBe("sent");
    expect(JSON.parse(mastodonFetch.mock.calls[0]![1]!.body as string)).toEqual({
      status: "Read more: https://example.com/cheese",
      in_reply_to_id: "100",
    });
  });

  it("replies to the part above, and names part 1 as Bluesky's root", async () => {
    await connectBoth();
    const post = await schedulePost(
      database,
      { text: "1", networks: ["bluesky"], replies: [{ text: "2" }, { text: "3" }] },
      NOW,
    );
    for (const [part, rkey] of [
      [1, "a"],
      [2, "b"],
    ] as const) {
      stubFetch(
        blueskySession(),
        Response.json({ uri: `at://${DID}/app.bsky.feed.post/${rkey}`, cid: `cid-${rkey}` }),
      );
      expect(await send(deliveryFor(post, "bluesky", part).id)).toBe("sent");
    }
    const fetchMock = stubFetch(
      blueskySession(),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/c`, cid: "cid-c" }),
    );
    expect(await send(deliveryFor(post, "bluesky", 3).id)).toBe("sent");
    expect(JSON.parse(fetchMock.mock.calls[1]![1]!.body as string).record.reply).toEqual({
      root: { uri: `at://${DID}/app.bsky.feed.post/a`, cid: "cid-a" },
      parent: { uri: `at://${DID}/app.bsky.feed.post/b`, cid: "cid-b" },
    });
  });

  it("counts a later part's own images for the request budget", async () => {
    await connectBoth();
    const image = await saveImage(database, store, { data: TEST_IMAGES.png });
    const post = await schedulePost(
      database,
      { text: "1", networks: ["mastodon"], replies: [{ text: "2", media_ids: [image.id] }] },
      NOW,
    );
    expect(await findDueDeliveries(database, 10, NOW)).toEqual([
      { id: deliveryFor(post, "mastodon", 1).id, images: 0 },
    ]);
    stubFetch(Response.json({ id: "100", url: null }));
    await send(deliveryFor(post, "mastodon", 1).id);
    expect(await findDueDeliveries(database, 10, NOW)).toEqual([
      { id: deliveryFor(post, "mastodon", 2).id, images: 1 },
    ]);
  });
});

describe("partial failure, retry and cancel", () => {
  it("holds later parts on the failed network only, and retries just the failed part", async () => {
    await connectBoth();
    const post = await scheduleThread();
    stubFetch(
      blueskySession(),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/one`, cid: "cid-one" }),
    );
    await send(deliveryFor(post, "bluesky", 1).id);
    stubFetch(new Response("Bad gateway", { status: 502 }));
    expect(await send(deliveryFor(post, "mastodon", 1).id)).toBe("failed");

    // Bluesky carries on; Mastodon's part 2 waits for part 1.
    expect(await findDueDeliveryIds(database, 10, NOW)).toEqual([
      deliveryFor(post, "bluesky", 2).id,
    ]);
    const waiting = (await getPost(database, post.id))!.deliveries;
    expect(waiting.find((d) => d.network === "mastodon" && d.part === 2)!.waitingForPart).toBe(1);

    expect(await retryFailed(database, post.id, { network: "mastodon", part: 1 }, LATER)).toBe(1);
    stubFetch(Response.json({ id: "100", url: null }));
    expect(await send(deliveryFor(post, "mastodon", 1).id, LATER)).toBe("sent");
    expect(await findDueDeliveryIds(database, 10, LATER)).toContain(
      deliveryFor(post, "mastodon", 2).id,
    );
  });

  it("resends only the failed part 2, never the sent part 1", async () => {
    await connectBoth();
    const post = await scheduleThread();
    stubFetch(Response.json({ id: "100", url: null }));
    await send(deliveryFor(post, "mastodon", 1).id);
    stubFetch(new Response("Bad gateway", { status: 502 }));
    expect(await send(deliveryFor(post, "mastodon", 2).id)).toBe("failed");

    expect(await retryFailed(database, post.id, { network: "mastodon" }, LATER)).toBe(1);
    expect((await statusOf(deliveryFor(post, "mastodon", 1).id)).status).toBe("sent");
    const fetchMock = stubFetch(Response.json({ id: "101", url: null }));
    expect(await send(deliveryFor(post, "mastodon", 2).id, LATER)).toBe("sent");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string).in_reply_to_id).toBe("100");
  });

  it("cancels the later parts too, and they stop waiting", async () => {
    await connectBoth();
    const post = await scheduleThread();
    stubFetch(new Response("Bad gateway", { status: 502 }));
    await send(deliveryFor(post, "mastodon", 1).id);
    expect(await cancelPost(database, post.id)).toBe(3);
    const rows = await database
      .select({ status: deliveries.status })
      .from(deliveries)
      .where(and(eq(deliveries.postId, post.id), eq(deliveries.part, 2)));
    expect(rows.map((row) => row.status)).toEqual(["canceled", "canceled"]);
    const view = (await getPost(database, post.id))!.deliveries;
    expect(view.every((d) => d.waitingForPart === null)).toBe(true);
  });

  it("shows each part's own text in the queue", async () => {
    await connectBoth();
    await scheduleThread();
    const previews = (await listQueue(database)).upcoming.map((item) => [item.part, item.preview]);
    expect(previews).toContainEqual([1, "A new cheese arrived."]);
    expect(previews).toContainEqual([2, "Read more: https://example.com/cheese"]);
  });
});
