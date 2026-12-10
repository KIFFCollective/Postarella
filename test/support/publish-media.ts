// SPDX-License-Identifier: AGPL-3.0-or-later
// PublishMedia items for adapter tests, with a counter of how often each file is read.

import type { PublishMedia } from "../../server/adapters/types.ts";

export function testMedia(mime: string, altText: string, bytes = new Uint8Array([1, 2, 3])) {
  const item = {
    mime,
    altText,
    bytes: bytes.byteLength,
    reads: 0,
    async read() {
      item.reads++;
      return new Blob([bytes], { type: mime });
    },
  };
  return item satisfies PublishMedia;
}
