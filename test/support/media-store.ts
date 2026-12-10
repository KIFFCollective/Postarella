// SPDX-License-Identifier: AGPL-3.0-or-later
// An in-memory stand-in for the R2 bucket, shaped like the MediaStore interface.

import type { MediaStore } from "../../server/services/media.ts";

export function createTestMediaStore() {
  const files = new Map<string, { data: Uint8Array<ArrayBuffer>; contentType: string }>();
  const store: MediaStore = {
    async put(key, value, options) {
      files.set(key, { data: value, contentType: options.httpMetadata.contentType });
    },
    async get(key) {
      const file = files.get(key);
      if (!file) return null;
      return { blob: async () => new Blob([file.data], { type: file.contentType }) };
    },
    async delete(key) {
      files.delete(key);
    },
  };
  return { store, files };
}

/** The smallest byte sequences that pass the type check for each image type. */
export const TEST_IMAGES = {
  png: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]),
  jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]),
  gif: new TextEncoder().encode("GIF89a\x01\x00\x01\x00\x00\x00"),
};
