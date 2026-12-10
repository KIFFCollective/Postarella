// SPDX-License-Identifier: AGPL-3.0-or-later
// One post: its text (every part, for a thread), and each network's status, link and error, with cancel and
// retry buttons. The buttons call the same services as the MCP tools.

import { defineHandler, type InferProps } from "void";
import { getUser, requireAuth } from "void/auth";
import { db } from "void/db";
import type { PageParams } from "void/routes";
import { z } from "zod";
import { NETWORKS } from "../../server/adapters/types.ts";
import { cancelPost, retryFailed } from "../../server/services/deliveries.ts";
import { getPost } from "../../server/services/posts.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  if (!getUser()) {
    return c.redirect("/sign-in");
  }
  const { id } = c.req.param() as PageParams<"/posts/[id]">;
  return { post: await getPost(db, id) };
});

export const actions = {
  cancel: defineHandler(async (c) => {
    requireAuth(c);
    const { id } = c.req.param() as PageParams<"/posts/[id]">;
    await cancelPost(db, id);
  }),

  retry: defineHandler.withValidator({
    body: z.object({
      network: z.enum(NETWORKS).optional(),
      part: z.number().int().min(1).optional(),
    }),
  })(async (c, { body }) => {
    requireAuth(c);
    const { id } = c.req.param() as PageParams<"/posts/[id]">;
    await retryFailed(db, id, { network: body.network ?? null, part: body.part ?? null });
  }),
};
