// SPDX-License-Identifier: AGPL-3.0-or-later
// The Board: upcoming and recent deliveries, plus how to connect Claude.
// Each row links to its post, where slices can be canceled or retried.

import { defineHandler, type InferProps } from "void";
import { getUser } from "void/auth";
import { db } from "void/db";
import { mcpResourceUrl } from "../server/mcp-resource.ts";
import { listConnections } from "../server/services/connections.ts";
import { listQueue } from "../server/services/posts.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  const user = getUser();
  if (!user) {
    return c.redirect("/sign-in");
  }
  const [queue, connections] = await Promise.all([listQueue(db), listConnections(db)]);
  return {
    ownerName: user.name,
    mcpUrl: mcpResourceUrl(c.req.url),
    queue,
    hasConnections: connections.length > 0,
  };
});
