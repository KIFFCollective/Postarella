// SPDX-License-Identifier: AGPL-3.0-or-later
// The MCP tools. The MCP library is replaced by a recorder, so each tool's handler runs
// as written against the in-memory database, without any network or OAuth.

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Database } from "../server/database.ts";
import { connectBluesky } from "../server/services/connections.ts";
import { createTestDatabase } from "./support/database.ts";

const KEY = "0123456789abcdef".repeat(4);

const state = vi.hoisted(() => ({
  database: null as unknown,
  tools: new Map<string, { config: { inputSchema?: unknown }; handler: Handler }>(),
}));

type Handler = (input?: never) => Promise<{
  content: { type: string; text: string }[];
  isError?: boolean;
}>;

vi.mock("@modelcontextprotocol/server", () => ({
  McpServer: class {
    registerTool(name: string, config: { inputSchema?: unknown }, handler: Handler) {
      state.tools.set(name, { config, handler });
    }
  },
}));
vi.mock("void/db", async (importOriginal) => {
  const original = await importOriginal<typeof import("void/db")>();
  return {
    ...original,
    db: new Proxy({}, { get: (_target, key) => (state.database as never)[key] }),
  };
});
vi.mock("void/storage", () => ({ storage: {} }));

const { createPostarellaMcpServer } = await import("../server/mcp-server.ts");

let database: Database;

function call(name: string, input?: unknown) {
  const tool = state.tools.get(name);
  if (!tool) throw new Error(`No tool named ${name}`);
  return (tool.handler as (input: unknown) => ReturnType<Handler>)(input);
}

async function textOf(name: string, input?: unknown) {
  const result = await call(name, input);
  return { text: result.content[0]!.text, isError: result.isError === true };
}

async function connectBlueskyForTest() {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValueOnce(
      Response.json({
        accessJwt: "t",
        refreshJwt: "r",
        did: "did:plc:a",
        handle: "a.bsky.social",
      }),
    ),
  );
  await connectBluesky(database, { identifier: "a.bsky.social", appPassword: "pw" }, KEY);
}

beforeEach(() => {
  database = createTestDatabase();
  state.database = database;
  state.tools.clear();
  createPostarellaMcpServer();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MCP tools", () => {
  it("offers exactly the seven documented tools", () => {
    expect([...state.tools.keys()].sort()).toEqual([
      "cancel_post",
      "get_post",
      "list_connections",
      "list_queue",
      "retry_failed",
      "schedule_post",
      "upload_media",
    ]);
  });

  it("list_connections returns an empty list on a new deploy", async () => {
    const { text, isError } = await textOf("list_connections");
    expect(isError).toBe(false);
    expect(JSON.parse(text)).toEqual({ connections: [] });
  });

  it("list_connections never includes credentials", async () => {
    await connectBlueskyForTest();
    const { text } = await textOf("list_connections");
    expect(JSON.parse(text).connections).toEqual([
      { network: "bluesky", label: "@a.bsky.social", healthy: true },
    ]);
    expect(text).not.toContain("pw");
  });

  it("schedule_post, get_post and cancel_post work together", async () => {
    await connectBlueskyForTest();
    const scheduled = JSON.parse(
      (await textOf("schedule_post", { text: "Hello", networks: ["bluesky"] })).text,
    );
    expect(scheduled.deliveries).toHaveLength(1);

    const fetched = JSON.parse((await textOf("get_post", { post_id: scheduled.id })).text);
    expect(fetched.deliveries[0].status).toBe("pending");

    const canceled = JSON.parse((await textOf("cancel_post", { post_id: scheduled.id })).text);
    expect(canceled).toEqual({ canceled: 1 });
    const after = JSON.parse((await textOf("get_post", { post_id: scheduled.id })).text);
    expect(after.deliveries[0].status).toBe("canceled");
  });

  it("list_queue shows the upcoming delivery", async () => {
    await connectBlueskyForTest();
    await call("schedule_post", {
      text: "Soon",
      networks: ["bluesky"],
      scheduled_at: new Date(Date.now() + 3_600_000).toISOString(),
    });
    const queue = JSON.parse((await textOf("list_queue")).text);
    expect(queue.upcoming).toHaveLength(1);
  });

  it("returns a readable tool error for a network that is not connected", async () => {
    const { text, isError } = await textOf("schedule_post", {
      text: "Hello",
      networks: ["bluesky"],
    });
    expect(isError).toBe(true);
    expect(text).toMatch(/^Bluesky is not connected\./);
  });

  it("returns a readable tool error for an unknown post", async () => {
    const { text, isError } = await textOf("get_post", { post_id: "nope" });
    expect(isError).toBe(true);
    expect(text).toBe("No post has the id nope.");
  });

  it("upload_media refuses a URL that is not https", async () => {
    const { isError } = await textOf("upload_media", { url: "http://example.com/a.png" });
    expect(isError).toBe(true);
  });
});
