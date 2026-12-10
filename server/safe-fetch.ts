// SPDX-License-Identifier: AGPL-3.0-or-later
// Fetches an image from a URL someone else chose, for the `upload_media` tool.
//
// This is a server-side request forgery surface (SPEC section 12): a prompt injection
// or a mistake could point Claude at an address inside someone's network. The checks
// are layered, as decided after research R1 (docs/research/r1-safe-fetch.md):
//
//   1. https only, on the default port, with no user name or password in the URL.
//   2. No IP address hosts, and no special-use names such as localhost or .internal.
//   3. Redirects are followed by hand, at most 3, and every hop is checked again.
//   4. One 15 second timeout covers the whole fetch, body included.
//   5. Only a 200 answer is accepted (see the note on Cloudflare's refusals below).
//   6. The Content-Type must be an accepted image type, and the first bytes must
//      match it, because the header is whatever the remote server says.
//   7. The 20 MB cap is checked against Content-Length and again while streaming.
//
// DNS is not resolved here. Workers cannot pin an address, and Cloudflare's own
// fetch already refuses private destinations (see `fetchOnce`).

import { UserFacingError } from "./errors.ts";
import {
  baseMimeType,
  IMAGE_TYPES,
  isImageType,
  MAX_MEDIA_BYTES,
  SNIFF_BYTES,
  sniffImageType,
  type ImageType,
} from "./media-types.ts";

export const FETCH_TIMEOUT_MS = 15_000;

/**
 * Sent with every image request. A Worker's fetch sends no User-Agent of its own, and
 * some hosts refuse such requests: Wikimedia answers 403 under its User-Agent policy
 * (checked 2026-12-07). It names the software and where to find it, nothing personal.
 */
export const USER_AGENT = "Postarella/0.0.0 (+https://github.com/KIFFCollective/Postarella)";
export const MAX_REDIRECTS = 3;

export interface FetchedImage {
  data: Uint8Array<ArrayBuffer>;
  mime: ImageType;
}

// Names that never belong to a public website: RFC 6761 special-use names, the
// .local mDNS zone, .home.arpa (RFC 8375) and .internal (reserved for private use
// by ICANN in 2024). Matched as the whole name or as its last labels.
const SPECIAL_USE_SUFFIXES = [
  "localhost",
  "local",
  "localdomain",
  "internal",
  "home.arpa",
  "test",
  "invalid",
  "example",
  "onion",
  "alt",
];

/**
 * Checks a URL before any request is made. Returns the parsed URL, or throws a
 * UserFacingError saying what is wrong with it.
 */
export function checkPublicUrl(input: string | URL): URL {
  if (!URL.canParse(input)) throw new UserFacingError("That is not a valid URL.");
  const url = new URL(input);

  if (url.protocol !== "https:") throw new UserFacingError("Only https URLs can be fetched.");
  // The URL parser drops the default port, so "https://host:443/" has an empty port.
  if (url.port !== "") throw new UserFacingError("Only the standard https port (443) is allowed.");
  if (url.username !== "" || url.password !== "") {
    throw new UserFacingError("URLs with a user name or password are not allowed.");
  }

  // A trailing dot ("example.com.") names the same host, so remove it before checking.
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (isIpAddress(host)) {
    throw new UserFacingError("URLs with an IP address are not allowed. Use a domain name.");
  }
  if (!host.includes(".") || isSpecialUseName(host)) {
    throw new UserFacingError("That host name is not a public internet address.");
  }
  return url;
}

/**
 * Fetches an image from a public https URL with every check above. Throws a
 * UserFacingError with a short message; the remote server's own text is never
 * included (SPEC section 12).
 */
export async function fetchPublicImage(input: string): Promise<FetchedImage> {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  try {
    const response = await fetchFollowingRedirects(input, signal);
    return await readImage(response);
  } catch (error) {
    if (error instanceof UserFacingError) throw error;
    if (signal.aborted) {
      throw new UserFacingError(
        `The image took longer than ${FETCH_TIMEOUT_MS / 1000} seconds to download.`,
      );
    }
    throw new UserFacingError("The image could not be downloaded from that URL.");
  }
}

async function fetchFollowingRedirects(input: string, signal: AbortSignal): Promise<Response> {
  let url = checkPublicUrl(input);
  for (let redirects = 0; ; redirects++) {
    const response = await fetchOnce(url, signal);
    const location = response.headers.get("location");
    if (!isRedirect(response.status) || location === null) return response;

    await response.body?.cancel();
    if (redirects >= MAX_REDIRECTS) {
      throw new UserFacingError(`The URL redirected more than ${MAX_REDIRECTS} times.`);
    }
    // Location may be relative, so resolve it against the URL that sent it, then
    // check the new address exactly like the first one.
    if (!URL.canParse(location, url)) {
      throw new UserFacingError("The URL redirected to an address that is not valid.");
    }
    url = checkPublicUrl(new URL(location, url));
  }
}

/**
 * One request, without following redirects.
 *
 * Cloudflare refuses some destinations itself, at connect time, and checks the
 * address it actually connects to: an IP address URL gets error 1003 and a name
 * that resolves to a private, loopback or link-local address gets error 1016. This
 * was observed in production on 2026-12-07 (docs/research/r1-safe-fetch.md) but is
 * not documented by Cloudflare, so it could change. The refusals arrive as ordinary
 * 403 or 530 responses, not as thrown errors, which is why `readImage` accepts
 * nothing but 200.
 *
 * No credentials option is passed: a Worker's fetch has no cookie jar, so nothing
 * of the owner's is ever sent.
 */
function fetchOnce(url: URL, signal: AbortSignal): Promise<Response> {
  return fetch(url, {
    method: "GET",
    redirect: "manual",
    signal,
    headers: { Accept: IMAGE_TYPES.join(", "), "User-Agent": USER_AGENT },
  });
}

async function readImage(response: Response): Promise<FetchedImage> {
  if (response.status !== 200) {
    await response.body?.cancel();
    throw new UserFacingError(`The URL did not return the image (it answered ${response.status}).`);
  }

  const declared = baseMimeType(response.headers.get("content-type"));
  if (!isImageType(declared)) {
    await response.body?.cancel();
    throw new UserFacingError("The URL is not a JPEG, PNG, GIF or WebP image.");
  }

  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_MEDIA_BYTES) {
    await response.body?.cancel();
    throw new UserFacingError(tooLargeMessage());
  }

  const data = await readCapped(response);
  if (sniffImageType(data.subarray(0, SNIFF_BYTES)) !== declared) {
    throw new UserFacingError("The file's contents do not match the image type the URL gave.");
  }
  return { data, mime: declared };
}

/** Reads the body, stopping as soon as it passes the cap. */
async function readCapped(response: Response): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    // Cloudflare puts no limit on response size, and a Worker has 128 MB of memory,
    // so the count is checked on every chunk rather than after the download.
    if (total > MAX_MEDIA_BYTES) {
      await reader.cancel();
      throw new UserFacingError(tooLargeMessage());
    }
    chunks.push(value);
  }

  const data = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data;
}

function isRedirect(status: number): boolean {
  return [301, 302, 303, 307, 308].includes(status);
}

/**
 * True for IPv4 and IPv6 literals. The URL parser has already turned every IPv4
 * spelling ("0x7f.1", "2130706433") into dotted decimal, and keeps IPv6 in brackets.
 */
function isIpAddress(host: string): boolean {
  return host.startsWith("[") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

function isSpecialUseName(host: string): boolean {
  return SPECIAL_USE_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

function tooLargeMessage(): string {
  return `The image is larger than ${MAX_MEDIA_BYTES / (1024 * 1024)} MB.`;
}
