// SPDX-License-Identifier: AGPL-3.0-or-later
// Scheduling and sending, run against an in-memory copy of the real schema. Fetch
// is stubbed so no test talks to Bluesky.

import { connections, deliveries } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "void/db";
import type { Database } from "../server/database.ts";
import {
  connectBluesky,
  connectDiscord,
  connectMastodon,
  listConnections,
} from "../server/services/connections.ts";
import {
  cancelPost,
  claimDelivery,
  credentialSource,
  dispatchDelivery,
  estimateRequests,
  failStuckDeliveries,
  findDueDeliveries,
  findDueDeliveryIds,
  retryFailed,
  STUCK_MESSAGE,
} from "../server/services/deliveries.ts";
import { getPost, listQueue, schedulePost } from "../server/services/posts.ts";
import { createTestDatabase } from "./support/database.ts";
import { saveImage } from "../server/services/media.ts";
import { createTestMediaStore, TEST_IMAGES } from "./support/media-store.ts";

const KEY = "0123456789abcdef".repeat(4);
const NOW = new Date("2026-12-03T12:00:00Z");
const DID = "did:plc:alice123";

let database: Database;
const { store } = createTestMediaStore();

function blueskySession() {
  return Response.json({
    accessJwt: "token",
    refreshJwt: "r",
    did: DID,
    handle: "alice.bsky.social",
  });
}

function stubFetch(...responses: Response[]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const response of responses) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function connect() {
  stubFetch(blueskySession());
  await connectBluesky(
    database,
    { identifier: "alice.bsky.social", appPassword: "app-pass" },
    KEY,
    NOW,
  );
}

async function deliveryRow(id: string) {
  const [row] = await database.select().from(deliveries).where(eq(deliveries.id, id));
  return row!;
}

beforeEach(() => {
  database = createTestDatabase();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("connecting Bluesky", () => {
  it("stores the connection only after Bluesky accepts the credentials", async () => {
    await connect();
    expect(await listConnections(database)).toEqual([
      { network: "bluesky", label: "@alice.bsky.social", healthy: true },
    ]);
  });

  it("refuses credentials Bluesky rejects, and stores nothing", async () => {
    stubFetch(Response.json({ error: "AuthenticationRequired" }, { status: 401 }));
    await expect(
      connectBluesky(database, { identifier: "alice", appPassword: "wrong" }, KEY, NOW),
    ).rejects.toThrow("did not accept");
    expect(await listConnections(database)).toEqual([]);
  });
});

describe("scheduling", () => {
  it("creates a post with one pending delivery per network", async () => {
    await connect();
    const post = await schedulePost(
      database,
      {
        text: "Hello",
        networks: ["bluesky", "bluesky"],
        scheduled_at: "2026-12-03T13:30:00+01:00",
      },
      NOW,
    );
    expect(post.text).toBe("Hello");
    expect(post.deliveries).toHaveLength(1);
    expect(post.deliveries[0]).toMatchObject({
      network: "bluesky",
      status: "pending",
      // Stored in UTC whatever offset was given.
      scheduledAt: "2026-12-03T12:30:00.000Z",
    });
  });

  it("defaults to now, so the next dispatcher run sends it", async () => {
    await connect();
    const post = await schedulePost(database, { text: "Now", networks: ["bluesky"] }, NOW);
    expect(post.deliveries[0]!.scheduledAt).toBe(NOW.toISOString());
  });

  it("refuses a network that is not connected", async () => {
    await expect(
      schedulePost(database, { text: "Hi", networks: ["bluesky"] }, NOW),
    ).rejects.toThrow("Bluesky is not connected");
  });

  it("refuses a network this version cannot post to", async () => {
    await expect(
      schedulePost(database, { text: "Hi", networks: ["youtube"] }, NOW),
    ).rejects.toThrow("YouTube is not available");
  });

  it("refuses text over the limit and writes nothing", async () => {
    await connect();
    await expect(
      schedulePost(database, { text: "a".repeat(301), networks: ["bluesky"] }, NOW),
    ).rejects.toThrow("300 characters");
    expect((await listQueue(database)).upcoming).toEqual([]);
  });

  it("attaches images in order and returns them with the post", async () => {
    await connect();
    const first = await saveImage(database, store, { data: TEST_IMAGES.png, altText: "One" });
    const second = await saveImage(database, store, { data: TEST_IMAGES.jpeg, altText: "Two" });
    const post = await schedulePost(
      database,
      { text: "", networks: ["bluesky"], media_ids: [second.id, first.id] },
      NOW,
    );
    expect(post.media.map((item) => item.altText)).toEqual(["Two", "One"]);
    expect((await getPost(database, post.id))!.media.map((item) => item.id)).toEqual([
      second.id,
      first.id,
    ]);
  });

  it("refuses an unknown image id and writes nothing", async () => {
    await connect();
    await expect(
      schedulePost(database, { text: "Hi", networks: ["bluesky"], media_ids: ["nope"] }, NOW),
    ).rejects.toThrow("No image has the id nope");
    expect((await listQueue(database)).upcoming).toEqual([]);
  });

  it("refuses an image too large for a network, before writing anything", async () => {
    await connect();
    const big = new Uint8Array(2_000_001);
    big.set(TEST_IMAGES.png);
    const image = await saveImage(database, store, { data: big });
    await expect(
      schedulePost(database, { text: "Hi", networks: ["bluesky"], media_ids: [image.id] }, NOW),
    ).rejects.toThrow("Postarella does not shrink images");
    expect((await listQueue(database)).upcoming).toEqual([]);
  });

  it("refuses a time in the past", async () => {
    await connect();
    await expect(
      schedulePost(
        database,
        { text: "Hi", networks: ["bluesky"], scheduled_at: "2026-12-03T11:00:00Z" },
        NOW,
      ),
    ).rejects.toThrow("in the past");
  });
});

describe("dispatching", () => {
  async function scheduleNow(text = "Hello https://example.com") {
    await connect();
    const post = await schedulePost(database, { text, networks: ["bluesky"] }, NOW);
    return { postId: post.id, deliveryId: post.deliveries[0]!.id };
  }

  it("finds only pending deliveries whose time has come", async () => {
    await connect();
    const due = await schedulePost(database, { text: "Due", networks: ["bluesky"] }, NOW);
    await schedulePost(
      database,
      { text: "Later", networks: ["bluesky"], scheduled_at: "2026-12-03T12:05:00Z" },
      NOW,
    );
    expect(await findDueDeliveryIds(database, 10, NOW)).toEqual([due.deliveries[0]!.id]);
  });

  it("lets only one caller claim a delivery", async () => {
    const { deliveryId } = await scheduleNow();
    expect(await claimDelivery(database, deliveryId, NOW)).toBe(true);
    expect(await claimDelivery(database, deliveryId, NOW)).toBe(false);

    const row = await deliveryRow(deliveryId);
    expect(row.status).toBe("sending");
    expect(row.attempts).toBe(1);
    expect(row.claimedAt).toBe(NOW.toISOString());
  });

  it("sends a due delivery and records the link", async () => {
    const { postId, deliveryId } = await scheduleNow();
    stubFetch(
      blueskySession(),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/xyz`, cid: "c" }),
    );

    expect(
      await dispatchDelivery(database, store, deliveryId, credentialSource(database, KEY), NOW),
    ).toBe("sent");

    const post = await getPost(database, postId);
    expect(post!.deliveries[0]).toMatchObject({
      status: "sent",
      remoteUrl: `https://bsky.app/profile/${DID}/post/xyz`,
      error: null,
    });
  });

  it("skips a delivery another run already claimed, without sending", async () => {
    const { deliveryId } = await scheduleNow();
    await claimDelivery(database, deliveryId, NOW);
    const fetchMock = stubFetch();

    expect(
      await dispatchDelivery(database, store, deliveryId, credentialSource(database, KEY), NOW),
    ).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("records a failure, does not retry, and flags rejected credentials", async () => {
    const { deliveryId } = await scheduleNow();
    const fetchMock = stubFetch(
      Response.json({ error: "AuthenticationRequired" }, { status: 401 }),
    );

    expect(
      await dispatchDelivery(database, store, deliveryId, credentialSource(database, KEY), NOW),
    ).toBe("failed");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const row = await deliveryRow(deliveryId);
    expect(row.status).toBe("failed");
    expect(row.error).toBe("Bluesky did not accept the handle or app password.");
    expect(await listConnections(database)).toMatchObject([{ network: "bluesky", healthy: false }]);
    // A failed delivery is not due again.
    expect(await findDueDeliveryIds(database, 10, NOW)).toEqual([]);
  });

  it("asks for a reconnect when stored credentials cannot be decrypted", async () => {
    const { deliveryId } = await scheduleNow();
    const fetchMock = stubFetch();
    const wrongKey = "fedcba9876543210".repeat(4);

    expect(
      await dispatchDelivery(
        database,
        store,
        deliveryId,
        credentialSource(database, wrongKey),
        NOW,
      ),
    ).toBe("failed");
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await deliveryRow(deliveryId)).error).toBe(
      "The stored Bluesky credentials could not be read. Reconnect Bluesky on the Connections page.",
    );
  });

  it("fails a delivery stuck in sending for over 10 minutes, and never resends it", async () => {
    const { deliveryId } = await scheduleNow();
    await claimDelivery(database, deliveryId, NOW);

    const nineMinutesLater = new Date(NOW.getTime() + 9 * 60 * 1000);
    expect(await failStuckDeliveries(database, nineMinutesLater)).toBe(0);

    const elevenMinutesLater = new Date(NOW.getTime() + 11 * 60 * 1000);
    expect(await failStuckDeliveries(database, elevenMinutesLater)).toBe(1);
    const row = await deliveryRow(deliveryId);
    expect(row.status).toBe("failed");
    expect(row.error).toBe(STUCK_MESSAGE);
  });

  it("lists upcoming and finished deliveries", async () => {
    const { deliveryId } = await scheduleNow("First post");
    stubFetch(
      blueskySession(),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/1`, cid: "c" }),
    );
    await dispatchDelivery(database, store, deliveryId, credentialSource(database, KEY), NOW);
    await schedulePost(
      database,
      { text: "Second post", networks: ["bluesky"], scheduled_at: "2026-12-03T15:00:00Z" },
      NOW,
    );

    const queue = await listQueue(database);
    expect(queue.upcoming.map((item) => item.preview)).toEqual(["Second post"]);
    expect(queue.recent.map((item) => [item.preview, item.status])).toEqual([
      ["First post", "sent"],
    ]);
  });
});

describe("two networks, overrides, cancel and retry (M2)", () => {
  async function connectBoth() {
    await connect();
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

  it("stores the Mastodon connection with the instance address", async () => {
    await connectBoth();
    expect(await listConnections(database)).toEqual([
      { network: "bluesky", label: "@alice.bsky.social", healthy: true },
      { network: "mastodon", label: "@alice@mastodon.example", healthy: true },
    ]);
  });

  it("checks each network against its own text", async () => {
    await connectBoth();
    const long = "a".repeat(400);
    // 400 characters is too long for Bluesky but fine for this Mastodon instance.
    await expect(
      schedulePost(database, { text: long, networks: ["bluesky", "mastodon"] }, NOW),
    ).rejects.toThrow("Bluesky allows 300");
    const post = await schedulePost(
      database,
      { text: "Short", networks: ["bluesky", "mastodon"], text_overrides: { mastodon: long } },
      NOW,
    );
    expect(post.deliveries.map((d) => [d.network, d.textOverride])).toEqual([
      ["bluesky", null],
      ["mastodon", long],
    ]);
  });

  it("reports each network's own text that is too long, keyed by network", async () => {
    await connectBoth();
    const long = "a".repeat(600);
    await expect(
      schedulePost(
        database,
        {
          text: "Short",
          networks: ["bluesky", "mastodon"],
          text_overrides: { bluesky: long, mastodon: long },
        },
        NOW,
      ),
    ).rejects.toMatchObject({
      byNetwork: {
        bluesky: expect.stringContaining("Bluesky allows 300"),
        mastodon: expect.stringContaining("allows 500"),
      },
    });
    expect(await listQueue(database)).toEqual({ upcoming: [], recent: [] });
  });

  it("reports the network's own text even when another network also has a problem", async () => {
    await connectBoth();
    // Bluesky is checked first and its problem is in the main text, not in an override.
    await expect(
      schedulePost(
        database,
        {
          text: "a".repeat(400),
          networks: ["bluesky", "mastodon"],
          text_overrides: { mastodon: "a".repeat(600) },
        },
        NOW,
      ),
    ).rejects.toMatchObject({ byNetwork: { mastodon: expect.stringContaining("allows 500") } });
  });

  it("refuses an override for a network that is not in the list", async () => {
    await connectBoth();
    await expect(
      schedulePost(
        database,
        { text: "Hi", networks: ["bluesky"], text_overrides: { mastodon: "Hello" } },
        NOW,
      ),
    ).rejects.toThrow("Mastodon is not in the list");
  });

  it("sends different text to each network, and retries only the failed delivery", async () => {
    await connectBoth();
    const post = await schedulePost(
      database,
      {
        text: "Bluesky version",
        networks: ["bluesky", "mastodon"],
        text_overrides: { mastodon: "Mastodon version" },
      },
      NOW,
    );
    const bluesky = post.deliveries.find((d) => d.network === "bluesky")!;
    const mastodon = post.deliveries.find((d) => d.network === "mastodon")!;

    // Bluesky succeeds; Mastodon is down.
    stubFetch(
      blueskySession(),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/1`, cid: "c" }),
    );
    expect(
      await dispatchDelivery(database, store, bluesky.id, credentialSource(database, KEY), NOW),
    ).toBe("sent");
    const mastodonFetch = stubFetch(new Response("Bad gateway", { status: 502 }));
    expect(
      await dispatchDelivery(database, store, mastodon.id, credentialSource(database, KEY), NOW),
    ).toBe("failed");
    expect(JSON.parse(mastodonFetch.mock.calls[0]![1]!.body as string)).toEqual({
      status: "Mastodon version",
    });

    const later = new Date(NOW.getTime() + 60_000);
    expect(await retryFailed(database, post.id, {}, later)).toBe(1);
    const afterRetry = await getPost(database, post.id);
    expect(afterRetry!.deliveries.map((d) => [d.network, d.status])).toEqual([
      ["bluesky", "sent"],
      ["mastodon", "pending"],
    ]);
    expect((await deliveryRow(mastodon.id)).error).toBeNull();

    // The retry sends the same idempotency key, so Mastodon can spot a duplicate.
    const retryFetch = stubFetch(
      Response.json({ id: "42", url: "https://mastodon.example/@alice/42" }),
    );
    expect(
      await dispatchDelivery(database, store, mastodon.id, credentialSource(database, KEY), later),
    ).toBe("sent");
    const headers = retryFetch.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers["Idempotency-Key"]).toBe(mastodon.id);
    expect((await deliveryRow(mastodon.id)).attempts).toBe(2);
  });

  it("retries one network only when asked", async () => {
    await connectBoth();
    const post = await schedulePost(
      database,
      { text: "Hi", networks: ["bluesky", "mastodon"] },
      NOW,
    );
    for (const delivery of post.deliveries) {
      stubFetch(new Response("down", { status: 503 }));
      await dispatchDelivery(database, store, delivery.id, credentialSource(database, KEY), NOW);
    }
    expect(await retryFailed(database, post.id, { network: "mastodon" }, NOW)).toBe(1);
    const statuses = (await getPost(database, post.id))!.deliveries.map((d) => [
      d.network,
      d.status,
    ]);
    expect(statuses).toEqual([
      ["bluesky", "failed"],
      ["mastodon", "pending"],
    ]);
  });

  it("cancels only deliveries that have not started", async () => {
    await connectBoth();
    const post = await schedulePost(
      database,
      { text: "Hi", networks: ["bluesky", "mastodon"] },
      NOW,
    );
    const bluesky = post.deliveries.find((d) => d.network === "bluesky")!;
    await claimDelivery(database, bluesky.id, NOW);

    expect(await cancelPost(database, post.id, NOW)).toBe(1);
    const statuses = (await getPost(database, post.id))!.deliveries.map((d) => [
      d.network,
      d.status,
    ]);
    expect(statuses).toEqual([
      ["bluesky", "sending"],
      ["mastodon", "canceled"],
    ]);
    // A canceled delivery is never sent and cannot be retried.
    expect(await findDueDeliveryIds(database, 10, NOW)).toEqual([]);
    expect(await retryFailed(database, post.id, {}, NOW)).toBe(0);
  });

  it("explains an unknown post id", async () => {
    await expect(cancelPost(database, "nope")).rejects.toThrow("No post has the id nope");
    await expect(retryFailed(database, "nope")).rejects.toThrow("No post has the id nope");
  });
});

describe("dispatching posts with images", () => {
  it("reports each due delivery's image count, for the request budget", async () => {
    await connect();
    const image = await saveImage(database, store, { data: TEST_IMAGES.png, altText: "A" });
    const post = await schedulePost(
      database,
      { text: "Hi", networks: ["bluesky"], media_ids: [image.id, image.id] },
      NOW,
    );
    expect(await findDueDeliveries(database, 5, NOW)).toEqual([
      { id: post.deliveries[0]!.id, images: 2 },
    ]);
    expect(estimateRequests(0)).toBe(2);
    expect(estimateRequests(4)).toBe(10);
  });

  it("sends the stored images to the network", async () => {
    await connect();
    const image = await saveImage(database, store, { data: TEST_IMAGES.png, altText: "Brie" });
    const post = await schedulePost(
      database,
      { text: "Hi", networks: ["bluesky"], media_ids: [image.id] },
      NOW,
    );
    const fetchMock = stubFetch(
      blueskySession(),
      Response.json({ blob: { $type: "blob", ref: { $link: "b1" } } }),
      Response.json({ uri: `at://${DID}/app.bsky.feed.post/abc` }),
    );
    expect(
      await dispatchDelivery(
        database,
        store,
        post.deliveries[0]!.id,
        credentialSource(database, KEY),
        NOW,
      ),
    ).toBe("sent");
    const uploaded = fetchMock.mock.calls[1]![1]!.body as Blob;
    expect(new Uint8Array(await uploaded.arrayBuffer())).toEqual(TEST_IMAGES.png);
    const record = JSON.parse(fetchMock.mock.calls[2]![1]!.body as string).record;
    expect(record.embed.images[0].alt).toBe("Brie");
  });
});

describe("Discord", () => {
  const WEBHOOK_URL = "https://discord.com/api/webhooks/111/secret-token";

  async function connectDiscordWebhook() {
    stubFetch(Response.json({ name: "Announcements", guild_id: "999", channel_id: "555" }));
    await connectDiscord(database, { webhookUrl: WEBHOOK_URL }, KEY, NOW);
  }

  it("stores the webhook encrypted, never as plain text", async () => {
    await connectDiscordWebhook();
    expect(await listConnections(database)).toEqual([
      { network: "discord", label: "Announcements", healthy: true },
    ]);
    const [row] = await database.select().from(connections);
    expect(JSON.stringify(row)).not.toContain("secret-token");
  });

  it("refuses a URL that is not a Discord webhook without calling anyone", async () => {
    const fetchMock = stubFetch();
    await expect(
      connectDiscord(database, { webhookUrl: "https://example.com/hook" }, KEY, NOW),
    ).rejects.toThrow(/Discord webhook URL/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts an image with alt text and records the message link", async () => {
    await connectDiscordWebhook();
    const image = await saveImage(database, store, { data: TEST_IMAGES.png, altText: "A square" });
    const post = await schedulePost(
      database,
      { text: "Fresh", networks: ["discord"], media_ids: [image.id] },
      NOW,
    );
    const deliveryId = post.deliveries[0]!.id;

    const fetchMock = stubFetch(Response.json({ id: "777", channel_id: "555" }));
    expect(
      await dispatchDelivery(database, store, deliveryId, credentialSource(database, KEY), NOW),
    ).toBe("sent");
    const form = fetchMock.mock.calls[0]![1]!.body as FormData;
    expect(JSON.parse(form.get("payload_json") as string).attachments).toEqual([
      { id: 0, filename: "image-1.png", description: "A square" },
    ]);
    expect((await getPost(database, post.id))!.deliveries[0]).toMatchObject({
      status: "sent",
      remoteUrl: "https://discord.com/channels/999/555/777",
    });
  });

  it("marks the connection broken when the webhook was deleted", async () => {
    await connectDiscordWebhook();
    const post = await schedulePost(database, { text: "Hi", networks: ["discord"] }, NOW);
    stubFetch(new Response("{}", { status: 404 }));
    expect(
      await dispatchDelivery(
        database,
        store,
        post.deliveries[0]!.id,
        credentialSource(database, KEY),
        NOW,
      ),
    ).toBe("failed");
    expect(await listConnections(database)).toMatchObject([{ network: "discord", healthy: false }]);
  });
});
