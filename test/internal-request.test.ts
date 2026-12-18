// SPDX-License-Identifier: AGPL-3.0-or-later
// The in-process marker that keeps /internal/dispatch closed to everyone else.

import { describe, expect, it } from "vite-plus/test";
import { internalHeaders, isInternalRequest } from "../server/internal-request.ts";

function requestWith(headers: Record<string, string>) {
  return new Request("https://example.com/internal/dispatch", { method: "POST", headers });
}

describe("isInternalRequest", () => {
  it("accepts a request that carries the headers made in this isolate", () => {
    expect(isInternalRequest(requestWith(internalHeaders()))).toBe(true);
  });

  it("refuses a request with no marker", () => {
    internalHeaders();
    expect(isInternalRequest(requestWith({}))).toBe(false);
  });

  it("refuses a request with a guessed marker", () => {
    const [name] = Object.keys(internalHeaders());
    expect(isInternalRequest(requestWith({ [name!]: "guess" }))).toBe(false);
  });

  it("uses the same token every time within one isolate", () => {
    expect(internalHeaders()).toEqual(internalHeaders());
  });
});
