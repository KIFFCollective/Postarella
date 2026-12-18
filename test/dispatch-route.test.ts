// SPDX-License-Identifier: AGPL-3.0-or-later
// The route the cron job calls every minute. Void's modules are replaced by small
// fakes, so the real handler runs against the in-memory database with fetch stubbed.

import { deliveries } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "void/db";
import type { Database } from "../server/database.ts";
import { internalHeaders } from "../server/internal-request.ts";
import { connectBluesky } from "../server/services/connections.ts";
import { schedulePost } from "../server/services/posts.ts";
import { createTestDatabase } from "./support/database.ts";

const KEY = "0123456789abcdef".repeat(4);
const DID = "did:plc:alice123";

const state = vi.hoisted(() => ({ database: null as unknown }));

vi.mock("void", () => ({ defineHandler: (handler: unknown) => handler }));
vi.mock("void/auth", () => ({ getAuth: () => ({ api: {} }) }));
// The route asks for a database with createDb; hand it the test one. The test database
// itself is built with the real createDb, so use that until a test database is set.
vi.mock("void/db", async (importOriginal) => {
  const original = await importOriginal<typeof import("void/db")>();
  return {
    ...original,
    createDb: (...args: Parameters<typeof original.createDb>) =>
      state.database ?? original.createDb(...args),
  };
});
vi.mock("void/env", () => ({ env: { CREDENTIALS_KEY: "0123456789abcdef".repeat(4) } }));
vi.mock("void/storage", () => ({ storage: {} }));

const { POST } = await import("../routes/internal/dispatch.ts");

let database: Database;

function callRoute(request: Request) {
  const notFound = vi.fn(() => new Response("Not found", { status: 404 }));
  const json = vi.fn((body: unknown) => Response.json(body));
  const context = { req: { raw: request }, env: { DB: {} }, notFound, json };
  return { result: (POST as unknown as (c: typeof context) => Promise<Response>)(context), json };
}

function internalRequest() {
  return new Request("https://worker.local/internal/dispatch", {
    method: "POST",
    headers: internalHeaders(),
  });
}

async function connectAndSchedule(count: number) {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ accessJwt: "t", refreshJwt: "r", did: DID, handle: "alice.bsky.social" }),
      ),
  );
  await connectBluesky(database, { identifier: "alice.bsky.social", appPassword: "pw" }, KEY);
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    // Scheduled as if it were 2026-12-03, so it is already due when the route runs.
    const post = await schedulePost(
      database,
      { text: `Post ${i}`, networks: ["bluesky"] },
      new Date("2026-12-03T12:00:00Z"),
    );
    ids.push(post.deliveries[0]!.id);
  }
  return ids;
}

beforeEach(() => {
  state.database = null;
  database = createTestDatabase();
  state.database = database;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /internal/dispatch", () => {
  it("answers 404 to a request that is not from this Worker", async () => {
    const outside = new Request("https://example.com/internal/dispatch", { method: "POST" });
    const response = await callRoute(outside).result;
    expect(response.status).toBe(404);
  });

  it("does nothing when no delivery is due", async () => {
    const response = await callRoute(internalRequest()).result;
    expect(await response.json()).toEqual({ stuck: 0, outcomes: {} });
  });

  it("sends a due delivery and reports the outcome", async () => {
    const [id] = await connectAndSchedule(1);
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ accessJwt: "t", refreshJwt: "r", did: DID, handle: "alice.bsky.social" }),
      )
      .mockResolvedValueOnce(Response.json({ uri: `at://${DID}/app.bsky.feed.post/1`, cid: "c" }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await callRoute(internalRequest()).result;

    expect(await response.json()).toEqual({ stuck: 0, outcomes: { [id!]: "sent" } });
    const [row] = await database.select().from(deliveries).where(eq(deliveries.id, id!));
    expect(row!.status).toBe("sent");
  });

  it("sends at most five deliveries in one run", async () => {
    await connectAndSchedule(7);
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockImplementation(async (input) =>
          String(input).includes("createSession")
            ? Response.json({ accessJwt: "t", refreshJwt: "r", did: DID, handle: "a.bsky.social" })
            : Response.json({ uri: `at://${DID}/app.bsky.feed.post/1`, cid: "c" }),
        ),
    );

    const response = await callRoute(internalRequest()).result;
    const { outcomes } = (await response.json()) as { outcomes: Record<string, string> };

    expect(Object.keys(outcomes)).toHaveLength(5);
    const pending = await database
      .select()
      .from(deliveries)
      .where(eq(deliveries.status, "pending"));
    expect(pending).toHaveLength(2);
  });
});
