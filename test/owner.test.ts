// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vite-plus/test";
import { APIError } from "better-auth/api";
import { OWNER_EXISTS_MESSAGE, assertNoOwnerYet } from "../server/owner.ts";

describe("assertNoOwnerYet", () => {
  it("lets the first account through", async () => {
    await expect(assertNoOwnerYet(async () => 0)).resolves.toBeUndefined();
  });

  it("rejects every account after the owner exists", async () => {
    const attempt = assertNoOwnerYet(async () => 1);
    await expect(attempt).rejects.toBeInstanceOf(APIError);
    await expect(attempt).rejects.toThrow(OWNER_EXISTS_MESSAGE);
  });

  it("rejects when several users somehow exist", async () => {
    await expect(assertNoOwnerYet(async () => 5)).rejects.toBeInstanceOf(APIError);
  });

  it("fails closed when the user count cannot be read", async () => {
    const brokenCount = async () => {
      throw new Error("database unavailable");
    };
    await expect(assertNoOwnerYet(brokenCount)).rejects.toThrow("database unavailable");
  });
});
