// SPDX-License-Identifier: AGPL-3.0-or-later
// An error whose message is written for the owner and is safe to show anywhere:
// in a tool result, on a dashboard page, or in a delivery's error column. It never
// contains credentials or raw text from another service.

import type { Network } from "./adapters/types.ts";

export class UserFacingError extends Error {
  override name = "UserFacingError";
}

/**
 * A post was refused because of text written for particular networks. The messages are
 * kept per network, so a page can show each one at its own box.
 */
export class OverrideTextError extends UserFacingError {
  override name = "OverrideTextError";

  constructor(readonly byNetwork: Partial<Record<Network, string>>) {
    super(Object.values(byNetwork).join(" "));
  }
}
