// SPDX-License-Identifier: AGPL-3.0-or-later
// Images: the stored images (called the Cellar in the dashboard). Upload an image with its alt text, change alt text, or
// delete an image no waiting post uses. The same media service backs the MCP tool
// upload_media, so both follow the same rules.

import { defineHandler, type InferProps } from "void";
import { getUser, requireAuth } from "void/auth";
import { db } from "void/db";
import { ValidationError } from "void/handler";
import { storage } from "void/storage";
import { z } from "zod";
import { UserFacingError } from "../server/errors.ts";
import { MAX_MEDIA_BYTES } from "../server/media-types.ts";
import {
  deleteMedia,
  listMedia,
  MAX_ALT_TEXT_LENGTH,
  saveImage,
  setAltText,
} from "../server/services/media.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  if (!getUser()) {
    return c.redirect("/sign-in");
  }
  return { media: await listMedia(db), maxAltText: MAX_ALT_TEXT_LENGTH };
});

export const actions = {
  upload: defineHandler(async (c) => {
    requireAuth(c);
    const body = await c.req.parseBody();
    const file = body["file"];
    const altText = typeof body["alt_text"] === "string" ? body["alt_text"] : "";
    if (!(file instanceof File) || file.size === 0) {
      throw new ValidationError({ file: "Choose an image to upload." });
    }
    // Refuse before reading a file that is obviously too large into memory.
    if (file.size > MAX_MEDIA_BYTES) {
      throw new ValidationError({ file: "The image is larger than 20 MB." });
    }
    // The browser's file.name and file.type are not used: the service picks the key
    // and reads the type from the file's own bytes.
    const data = new Uint8Array(await file.arrayBuffer());
    await showErrorsOn("file", () => saveImage(db, storage, { data, altText }));
  }),

  alt: defineHandler.withValidator({
    body: z.object({ id: z.string(), alt_text: z.string() }),
  })(async (c, { body }) => {
    requireAuth(c);
    await showErrorsOn("alt_text", () => setAltText(db, body.id, body.alt_text));
  }),

  delete: defineHandler.withValidator({ body: z.object({ id: z.string() }) })(
    async (c, { body }) => {
      requireAuth(c);
      await showErrorsOn("id", () => deleteMedia(db, storage, body.id));
    },
  ),
};

/** Turns a readable service error into a form error on `field`. */
async function showErrorsOn(field: string, work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error) {
    if (error instanceof UserFacingError) throw new ValidationError({ [field]: error.message });
    throw error;
  }
}
