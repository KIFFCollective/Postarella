// SPDX-License-Identifier: AGPL-3.0-or-later
// The root route. Signed out, it is the public landing page. Signed in, it is the Board:
// upcoming and recent deliveries, plus how to connect Claude. Each row links to its post,
// where deliveries can be canceled or retried.

import { defineHandler } from "void";
import { getUser } from "void/auth";
import { db } from "void/db";
import { mcpResourceUrl } from "../server/mcp-resource.ts";
import { listConnections } from "../server/services/connections.ts";
import { listQueue } from "../server/services/posts.ts";
import { ownerExists } from "../server/owner.ts";
import { countUsers } from "../server/user-count.ts";

export type BoardProps = {
  ownerName: string;
  mcpUrl: string;
  queue: Awaited<ReturnType<typeof listQueue>>;
  hasConnections: boolean;
};

export type Props = { signedIn: false; hasOwner: boolean } | ({ signedIn: true } & BoardProps);

export const loader = defineHandler(async (c): Promise<Props> => {
  const user = getUser();
  if (!user) {
    // Visitors see the landing page. `hasOwner` only picks the wording of its link:
    // "Set up" on a fresh deploy, "Sign in" after that.
    return { signedIn: false, hasOwner: await ownerExists(() => countUsers(c)) };
  }
  const [queue, connections] = await Promise.all([listQueue(db), listConnections(db)]);
  return {
    signedIn: true,
    ownerName: user.name,
    mcpUrl: mcpResourceUrl(c.req.url),
    queue,
    hasConnections: connections.length > 0,
  };
});
