// Scheduling and sending, run against an in-memory copy of the real schema. Fetch
// is stubbed so no test talks to Bluesky.

import { deliveries } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "void/db";
import type { Database } from "../server/database.ts";
import { connectBluesky, listConnections } from "../server/services/connections.ts";
import {
  claimDelivery,
  dispatchDelivery,
  failStuckDeliveries,
  findDueDeliveryIds,
  STUCK_MESSAGE,
} from "../server/services/deliveries.ts";
import { getPost, listQueue, schedulePost } from "../server/services/posts.ts";
import { createTestDatabase } from "./support/database.ts";

const KEY = "0123456789abcdef".repeat(4);
const NOW = new Date("2026-12-03T12:00:00Z");
const DID = "did:plc:alice123";

let database: Database;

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
      schedulePost(database, { text: "Hi", networks: ["mastodon"] }, NOW),
    ).rejects.toThrow("Mastodon is not available");
  });

  it("refuses text over the limit and writes nothing", async () => {
    await connect();
    await expect(
      schedulePost(database, { text: "a".repeat(301), networks: ["bluesky"] }, NOW),
    ).rejects.toThrow("300 characters");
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

    expect(await dispatchDelivery(database, deliveryId, KEY, NOW)).toBe("sent");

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

    expect(await dispatchDelivery(database, deliveryId, KEY, NOW)).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("records a failure, does not retry, and flags rejected credentials", async () => {
    const { deliveryId } = await scheduleNow();
    const fetchMock = stubFetch(
      Response.json({ error: "AuthenticationRequired" }, { status: 401 }),
    );

    expect(await dispatchDelivery(database, deliveryId, KEY, NOW)).toBe("failed");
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

    expect(await dispatchDelivery(database, deliveryId, wrongKey, NOW)).toBe("failed");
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
    await dispatchDelivery(database, deliveryId, KEY, NOW);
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
