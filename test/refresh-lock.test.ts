// The refreshLock plugin, run inside a real Better Auth instance with its in-memory
// adapter. A fake X provider counts how many times it is asked to refresh.

import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { describe, expect, it } from "vite-plus/test";
import { REFRESH_IN_PROGRESS, refreshLock } from "../server/auth/refresh-lock.ts";

const HOUR = 60 * 60 * 1000;

function setup(refresh: (refreshToken: string) => Promise<unknown>) {
  const now = new Date();
  const tables: Record<string, Record<string, unknown>[]> = {
    user: [
      {
        id: "owner",
        name: "Owner",
        email: "owner@example.com",
        emailVerified: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    account: [
      {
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
      },
    ],
    session: [],
    verification: [],
  };

  const auth = betterAuth({
    baseURL: "http://localhost:3000",
    secret: "test-secret-that-is-long-enough-for-better-auth",
    database: memoryAdapter(tables),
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
  const account = () => tables.account![0]!;
  return { auth, getToken, account };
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

describe("refreshLock", () => {
  it("lets only one of two concurrent requests refresh", async () => {
    const { refresh, calls } = fakeRefresh();
    const { getToken, account } = setup(refresh);

    const results = await Promise.allSettled([getToken(), getToken()]);

    expect(calls).toEqual(["refresh-0"]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason.body?.code).toBe(REFRESH_IN_PROGRESS);
    expect(account().refreshToken).toBe("refresh-1");
    // Released after the endpoint finished.
    expect(account().refreshLockedUntil).toBe(0);
  });

  it("does not lock or refresh while the access token is still fresh", async () => {
    const { refresh, calls } = fakeRefresh();
    const { getToken, account } = setup(refresh);
    await getToken(); // refreshes once

    const [a, b] = await Promise.all([getToken(), getToken()]);
    expect(a.accessToken).toBe("access-1");
    expect(b.accessToken).toBe("access-1");
    expect(calls).toHaveLength(1);
    expect(account().refreshLockGeneration).toBe(1);
  });

  it("releases the lock when the refresh fails", async () => {
    let fail = true;
    const { refresh, calls } = fakeRefresh();
    const { getToken, account } = setup(async (token) => {
      if (fail) throw new Error("X is down");
      return refresh(token);
    });

    await expect(getToken()).rejects.toMatchObject({
      body: { code: "FAILED_TO_GET_ACCESS_TOKEN" },
    });
    expect(account().refreshLockedUntil).toBe(0);

    fail = false;
    const token = await getToken();
    expect(token.accessToken).toBe("access-1");
    expect(calls).toEqual(["refresh-0"]);
  });

  it("does not release a lock that another request claimed after it expired", async () => {
    const { refresh } = fakeRefresh();
    const { getToken, account } = setup(refresh);
    // Someone else holds a newer lock (generation 5) that has not expired.
    account().refreshLockedUntil = Date.now() + 60_000;
    account().refreshLockGeneration = 5;

    await expect(getToken()).rejects.toMatchObject({ body: { code: REFRESH_IN_PROGRESS } });
    expect(account().refreshLockGeneration).toBe(5);
    expect(account().refreshLockedUntil).toBeGreaterThan(Date.now());
  });

  it("locks /refresh-token every time, even with a fresh access token", async () => {
    const { refresh, calls } = fakeRefresh();
    const { auth } = setup(refresh);
    const forceRefresh = () =>
      auth.api.refreshToken({ body: { accountId: "x-account", userId: "owner" } });

    const results = await Promise.allSettled([forceRefresh(), forceRefresh()]);
    expect(calls).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
  });
});
