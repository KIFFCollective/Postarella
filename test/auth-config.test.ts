// SPDX-License-Identifier: AGPL-3.0-or-later
// The pieces of auth.ts that guard the deployment: the single-owner hook and the
// optional X provider. Void's defineAuth is replaced so the config can be read directly.

import { describe, expect, it, vi } from "vite-plus/test";
import { OWNER_EXISTS_MESSAGE } from "../server/owner.ts";

vi.mock("void/auth", () => ({ defineAuth: (build: unknown) => build }));
vi.mock("void/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("void/db")>()),
  db: {},
}));

const { default: buildAuth } = await import("../auth.ts");

type Build = (input: {
  defaults: Record<string, unknown>;
  request: Request;
  env: Record<string, unknown>;
}) => {
  socialProviders: Record<string, unknown>;
  account: { encryptOAuthTokens: boolean };
  databaseHooks: {
    user: {
      create: {
        before: (user: unknown, ctx: unknown) => Promise<{ data: unknown }>;
      };
    };
  };
  rateLimit: { storage: string };
};

function config(env: Record<string, unknown> = {}) {
  return (buildAuth as unknown as Build)({
    defaults: {},
    request: new Request("https://example.com/api/auth/sign-up/email"),
    env,
  });
}

function contextWithUsers(count: number) {
  return { context: { adapter: { count: vi.fn().mockResolvedValue(count) } } };
}

describe("owner-only sign-up", () => {
  const user = { email: "owner@example.com" };

  it("creates the first account", async () => {
    const result = await config().databaseHooks.user.create.before(user, contextWithUsers(0));
    expect(result).toEqual({ data: user });
  });

  it("refuses every account after the first, whichever route made it", async () => {
    const attempt = config().databaseHooks.user.create.before(user, contextWithUsers(1));
    await expect(attempt).rejects.toThrow(OWNER_EXISTS_MESSAGE);
  });

  it("fails closed when there is no request context to count users in", async () => {
    const attempt = config().databaseHooks.user.create.before(user, undefined);
    await expect(attempt).rejects.toThrow("No auth context");
  });
});

describe("auth settings", () => {
  it("leaves X out when its credentials are not set", () => {
    expect(config().socialProviders).toEqual({});
    expect(config({ X_CLIENT_ID: "id" }).socialProviders).toEqual({});
    expect(config({ X_CLIENT_ID: "", X_CLIENT_SECRET: "" }).socialProviders).toEqual({});
  });

  it("adds X when both credentials are set", () => {
    const providers = config({ X_CLIENT_ID: "id", X_CLIENT_SECRET: "secret" }).socialProviders;
    expect(Object.keys(providers)).toHaveLength(1);
  });

  it("encrypts stored OAuth tokens and keeps rate limits in the database", () => {
    const settings = config();
    expect(settings.account.encryptOAuthTokens).toBe(true);
    expect(settings.rateLimit.storage).toBe("database");
  });
});
