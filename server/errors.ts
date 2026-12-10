// SPDX-License-Identifier: AGPL-3.0-or-later
// An error whose message is written for the owner and is safe to show anywhere:
// in a tool result, on a dashboard page, or in a delivery's error column. It never
// contains credentials or raw text from another service.

export class UserFacingError extends Error {
  override name = "UserFacingError";
}
