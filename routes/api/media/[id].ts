// SPDX-License-Identifier: AGPL-3.0-or-later
// Serves one stored image to the signed-in owner, for thumbnails on the Images page and
// Compose pages. Networks never fetch from here: the dispatcher reads R2 directly.
//
// Uploaded files are served the way Void's storage guide recommends: `nosniff` so a
// browser never guesses a different type, and `attachment` so opening the URL
// directly downloads the file instead of showing it as a page on this site. An <img>
// tag still displays it. The type check on upload already refuses HTML and SVG;
// these headers are the second layer.

import { defineHandler } from "void";
import { getUser } from "void/auth";
import { db } from "void/db";
import { storage } from "void/storage";
import { z } from "zod";
import { readMediaFile } from "../../../server/services/media.ts";

export const GET = defineHandler.withValidator({ params: z.object({ id: z.string() }) })(async (
  c,
  { params },
) => {
  if (!getUser()) return c.notFound();

  const file = await readMediaFile(db, storage, params.id);
  if (!file) return c.notFound();

  return new Response(file.blob, {
    headers: {
      "Content-Type": file.mime,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "attachment",
      // Private: only the owner may see it, so shared caches must not keep it.
      "Cache-Control": "private, max-age=3600",
    },
  });
});
