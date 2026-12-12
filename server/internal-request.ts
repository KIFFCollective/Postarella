// SPDX-License-Identifier: AGPL-3.0-or-later
// Marks requests that the Worker makes to itself, in-process, through Void's server
// `fetch`. The token is random, made once per Worker isolate, and kept only in
// memory, so a caller outside the isolate cannot know it.
//
// Workers forbid generating random values at module load, so it is made on first use.

const HEADER = "x-postarella-internal";
let token: string | null = null;

function internalToken(): string {
  token ??= crypto.randomUUID();
  return token;
}

/** Headers to add to an in-process request. */
export function internalHeaders(): Record<string, string> {
  return { [HEADER]: internalToken() };
}

/** True if the request came from this same isolate. */
export function isInternalRequest(request: Request): boolean {
  return token !== null && request.headers.get(HEADER) === token;
}
