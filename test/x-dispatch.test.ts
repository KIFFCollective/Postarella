// Sending to X through the dispatcher, with Better Auth replaced by a small fake.

import { accountTable, userTable } from "@auth-schema";
import { deliveries } from "@schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "void/db";
import type { Database } from "../server/database.ts";
import {
  CredentialsBusyError,
  credentialSource,
  dispatchDelivery,
} from "../server/services/deliveries.ts";
import { schedulePost } from "../server/services/posts.ts";
import { recordXConnected } from "../server/services/x-connection.ts";
import { getXAccessToken, type AccessTokenApi } from "../server/services/x-token.ts";
import { createTestDatabase } from "./support/database.ts";
import { createTestMediaStore } from "./support/media-store.ts";

const KEY = "0123456789abcdef".repeat(4);
const NOW = new Date("2026-12-03T12:00:00Z");

let database: Database;
const { store } = createTestMediaStore();

beforeEach(async () => {
  database = createTestDatabase();
  await recordXConnected(database, "kifftest", NOW);
  await database.insert(userTable).values({
    id: "owner",
    name: "Owner",
    email: "owner@example.com",
    emailVerified: true,
    createdAt: NOW,
    updatedAt: NOW,
  });
  await database.insert(accountTable).values({
    id: "x-account",
    userId: "owner",
    providerId: "twitter",
    accountId: "12345",
    createdAt: NOW,
    updatedAt: NOW,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function scheduleToX(text = "Hello X") {
  const post = await schedulePost(database, { text, networks: ["x"] }, NOW);
  return post.deliveries[0]!.id;
}

async function status(id: string) {
  const [row] = await database.select().from(deliveries).where(eq(deliveries.id, id));
  return row!;
}

function apiReturning(result: () => Promise<{ accessToken?: string }>) {
  const getAccessToken = vi.fn<AccessTokenApi["getAccessToken"]>(result);
  return { api: { getAccessToken }, getAccessToken };
}

describe("X access tokens", () => {
  it("asks Better Auth for the linked account's token", async () => {
    const { api, getAccessToken } = apiReturning(async () => ({ accessToken: "token-1" }));
    expect(await getXAccessToken(database, api)).toBe("token-1");
    expect(getAccessToken).toHaveBeenCalledWith({
      body: { accountId: "x-account", userId: "owner" },
    });
  });

  it("reports a refresh already in progress as busy", async () => {
    const { api } = apiReturning(async () => {
      throw { body: { code: "REFRESH_IN_PROGRESS" } };
    });
    await expect(getXAccessToken(database, api)).rejects.toBeInstanceOf(CredentialsBusyError);
  });

  it("gives a readable error when the token cannot be had", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { api } = apiReturning(async () => {
      throw { body: { code: "FAILED_TO_GET_ACCESS_TOKEN" } };
    });
    await expect(getXAccessToken(database, api)).rejects.toThrow(/reconnect X/);
  });

  it("says so when X was never linked", async () => {
    await database.delete(accountTable);
    const { api } = apiReturning(async () => ({ accessToken: "unused" }));
    await expect(getXAccessToken(database, api)).rejects.toThrow("X is not connected");
  });
});

describe("dispatching to X", () => {
  it("sends with the token and records the link", async () => {
    const id = await scheduleToX();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: { id: "1800" } }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const { api } = apiReturning(async () => ({ accessToken: "token-1" }));
    const source = credentialSource(database, KEY, () => getXAccessToken(database, api));

    expect(await dispatchDelivery(database, store, id, source, NOW)).toBe("sent");
    expect((await status(id)).remoteUrl).toBe("https://x.com/i/web/status/1800");
  });

  it("leaves the delivery pending, unclaimed, while another request refreshes", async () => {
    const id = await scheduleToX();
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const { api } = apiReturning(async () => {
      throw { body: { code: "REFRESH_IN_PROGRESS" } };
    });
    const source = credentialSource(database, KEY, () => getXAccessToken(database, api));

    expect(await dispatchDelivery(database, store, id, source, NOW)).toBe("skipped");
    const row = await status(id);
    expect(row.status).toBe("pending");
    expect(row.attempts).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails the delivery when X is not set up on this deploy", async () => {
    const id = await scheduleToX();
    expect(await dispatchDelivery(database, store, id, credentialSource(database, KEY), NOW)).toBe(
      "failed",
    );
    expect((await status(id)).error).toBe("X is not set up on this Postarella.");
  });

  it("refuses a thread for X at schedule time, and writes nothing", async () => {
    await expect(
      schedulePost(
        database,
        { text: "Part 1", networks: ["x"], replies: [{ text: "Part 2" }] },
        NOW,
      ),
    ).rejects.toThrow("X cannot take threads");
    expect(await database.select().from(deliveries)).toEqual([]);
  });

  it("refuses to schedule X text over 280 weighted characters", async () => {
    await expect(scheduleToX("你".repeat(141))).rejects.toThrow(/allows 280 characters/);
  });
});

describe("X cost warning", () => {
  it("warns when the X text has a link, and only then", async () => {
    const withLink = await schedulePost(
      database,
      { text: "Read https://example.com", networks: ["x"] },
      NOW,
    );
    expect(withLink.warnings).toEqual([expect.stringMatching(/\$0\.20/)]);

    const plain = await schedulePost(database, { text: "No link", networks: ["x"] }, NOW);
    expect(plain.warnings).toEqual([]);
  });

  it("uses X's own text when it has one", async () => {
    const post = await schedulePost(
      database,
      { text: "Read https://example.com", networks: ["x"], text_overrides: { x: "No link here" } },
      NOW,
    );
    expect(post.warnings).toEqual([]);
  });
});
