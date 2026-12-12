// SPDX-License-Identifier: AGPL-3.0-or-later
// The refreshLock plugin, run inside a real Better Auth instance with its in-memory
// adapter. A fake X provider counts how many times it is asked to refresh.

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { memoryAdapter } from "better-auth/adapters/memory";
import { accountTable, schema, userTable } from "@auth-schema";
import { eq } from "void/db";
import { describe, expect, it } from "vite-plus/test";
import { REFRESH_IN_PROGRESS, refreshLock } from "../server/auth/refresh-lock.ts";
import { createTestDatabase } from "./support/database.ts";

const HOUR = 60 * 60 * 1000;

type Backend = "memory" | "sqlite";
type Row = Record<string, unknown>;

function seedRows() {
  const now = new Date();
  return {
    user: {
      id: "owner",
      name: "Owner",
      email: "owner@example.com",
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    } as Row,
    account: {
      id: "x-account",
      userId: "owner",
      providerId: "twitter",
      accountId: "12345",
      accessToken: "access-0",
      refreshToken: "refresh-0",
      // Already expired, so the next getAccessToken refreshes.
      accessTokenExpiresAt: new Date(now.getTime() - 1000),
      refreshLockedUntil: 0,
      refreshLockGeneration: 0,
      createdAt: now,
      updatedAt: now,
    } as Row,
  };
}

/**
 * A Better Auth instance with the plugin, on either the in-memory adapter or the
 * drizzle adapter over SQLite with every real migration applied. SQLite matters:
 * NULL comparisons and guarded updates behave differently from plain JavaScript.
 */
async function setup(
  backend: Backend,
  refresh: (refreshToken: string) => Promise<unknown>,
  overrides: Row = {},
) {
  const rows = seedRows();
  Object.assign(rows.account, overrides);

  let database;
  let readAccount: () => Promise<Row>;
  let writeAccount: (values: Row) => Promise<void>;
  if (backend === "memory") {
    const tables: Record<string, Row[]> = {
      user: [rows.user],
      account: [rows.account],
      session: [],
      verification: [],
    };
    database = memoryAdapter(tables);
    readAccount = async () => tables.account![0]!;
    writeAccount = async (values) => void Object.assign(tables.account![0]!, values);
  } else {
    const db = createTestDatabase();
    await db.insert(userTable).values(rows.user as never);
    await db.insert(accountTable).values(rows.account as never);
    database = drizzleAdapter(db, { provider: "sqlite", schema });
    readAccount = async () => {
      const [row] = await db.select().from(accountTable).where(eq(accountTable.id, "x-account"));
      return row as Row;
    };
    writeAccount = async (values) =>
      void (await db
        .update(accountTable)
        .set(values as never)
        .where(eq(accountTable.id, "x-account")));
  }

  const auth = betterAuth({
    baseURL: "http://localhost:3000",
    secret: "test-secret-that-is-long-enough-for-better-auth",
    database,
    socialProviders: {
      twitter: {
        clientId: "client",
        clientSecret: "secret",
        refreshAccessToken: refresh as never,
      },
    },
    plugins: [refreshLock()],
    logger: { disabled: true },
  });

  const getToken = () =>
    auth.api.getAccessToken({ body: { accountId: "x-account", userId: "owner" } });
  return { auth, getToken, readAccount, writeAccount };
}

/** A fake X token endpoint: slow, single-use tokens, counts its calls. */
function fakeRefresh() {
  const calls: string[] = [];
  let generation = 0;
  const refresh = async (refreshToken: string) => {
    calls.push(refreshToken);
    await new Promise((resolve) => setTimeout(resolve, 20));
    generation++;
    return {
      accessToken: `access-${generation}`,
      refreshToken: `refresh-${generation}`,
      accessTokenExpiresAt: new Date(Date.now() + 2 * HOUR),
    };
  };
  return { refresh, calls };
}

describe.each(["memory", "sqlite"] as const)("refreshLock (%s adapter)", (backend) => {
  it("lets only one of two concurrent requests refresh", async () => {
    const { refresh, calls } = fakeRefresh();
    const { getToken, readAccount } = await setup(backend, refresh);

    const results = await Promise.allSettled([getToken(), getToken()]);

    expect(calls).toEqual(["refresh-0"]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason.body?.code).toBe(REFRESH_IN_PROGRESS);
    expect((await readAccount()).refreshToken).toBe("refresh-1");
    // Released after the endpoint finished.
    expect((await readAccount()).refreshLockedUntil).toBe(0);
  });

  it("does not lock or refresh while the access token is still fresh", async () => {
    const { refresh, calls } = fakeRefresh();
    const { getToken, readAccount } = await setup(backend, refresh);
    await getToken(); // refreshes once

    const [a, b] = await Promise.all([getToken(), getToken()]);
    expect(a.accessToken).toBe("access-1");
    expect(b.accessToken).toBe("access-1");
    expect(calls).toHaveLength(1);
    expect((await readAccount()).refreshLockGeneration).toBe(1);
  });

  it("releases the lock when the refresh fails", async () => {
    let fail = true;
    const { refresh, calls } = fakeRefresh();
    const { getToken, readAccount } = await setup(backend, async (token) => {
      if (fail) throw new Error("X is down");
      return refresh(token);
    });

    await expect(getToken()).rejects.toMatchObject({
      body: { code: "FAILED_TO_GET_ACCESS_TOKEN" },
    });
    expect((await readAccount()).refreshLockedUntil).toBe(0);

    fail = false;
    const token = await getToken();
    expect(token.accessToken).toBe("access-1");
    expect(calls).toEqual(["refresh-0"]);
  });

  it("does not release a lock that another request claimed after it expired", async () => {
    const { refresh } = fakeRefresh();
    const { getToken, readAccount, writeAccount } = await setup(backend, refresh);
    // Someone else holds a newer lock (generation 5) that has not expired.
    await writeAccount({ refreshLockedUntil: Date.now() + 60_000, refreshLockGeneration: 5 });

    await expect(getToken()).rejects.toMatchObject({ body: { code: REFRESH_IN_PROGRESS } });
    expect((await readAccount()).refreshLockGeneration).toBe(5);
    expect((await readAccount()).refreshLockedUntil).toBeGreaterThan(Date.now());
  });

  it("locks /refresh-token every time, even with a fresh access token", async () => {
    const { refresh, calls } = fakeRefresh();
    const { auth } = await setup(backend, refresh);
    const forceRefresh = () =>
      auth.api.refreshToken({ body: { accountId: "x-account", userId: "owner" } });

    const results = await Promise.allSettled([forceRefresh(), forceRefresh()]);
    expect(calls).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  it("works on rows created before the plugin, whose lock fields are null", async () => {
    const { refresh, calls } = fakeRefresh();
    const { getToken, readAccount, writeAccount } = await setup(backend, refresh);
    await writeAccount({ refreshLockedUntil: null, refreshLockGeneration: null });

    const results = await Promise.allSettled([getToken(), getToken()]);
    expect(calls).toEqual(["refresh-0"]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await readAccount()).refreshLockedUntil).toBe(0);
  });
});
