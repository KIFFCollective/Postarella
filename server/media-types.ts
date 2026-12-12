// SPDX-License-Identifier: AGPL-3.0-or-later
// The image types Postarella accepts in v1, and how to recognise each one from its
// first bytes. A file's name, or the Content-Type a remote server sends, is chosen by
// someone else, so the bytes themselves decide what a file is.
//
// Resizing and format conversion are out of scope for v1 (roadmap M4): a file is
// sent to the networks exactly as it was uploaded.

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

/** The largest file Postarella stores (Operator decision, 2026-12-07). */
export const MAX_MEDIA_BYTES = 20 * 1024 * 1024;

/** How many bytes `sniffImageType` needs to see. */
export const SNIFF_BYTES = 12;

export function isImageType(value: string): value is ImageType {
  return (IMAGE_TYPES as readonly string[]).includes(value);
}

/**
 * The image type the first bytes belong to, or null if they are not one of the
 * accepted types. Signatures from the WHATWG MIME Sniffing standard, section 6.1.
 */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWithText(bytes, 0, "GIF87a") || startsWithText(bytes, 0, "GIF89a")) {
    return "image/gif";
  }
  // WebP is a RIFF container: "RIFF", four bytes of length, then "WEBP".
  if (startsWithText(bytes, 0, "RIFF") && startsWithText(bytes, 8, "WEBP")) return "image/webp";
  return null;
}

/** "image/JPEG; charset=binary" -> "image/jpeg". */
export function baseMimeType(contentType: string | null): string {
  return (contentType ?? "").split(";")[0]!.trim().toLowerCase();
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

function startsWithText(bytes: Uint8Array, offset: number, text: string): boolean {
  for (let index = 0; index < text.length; index++) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}
