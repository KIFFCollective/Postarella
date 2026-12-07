// The dispatcher. The cron job (crons/dispatch.ts) calls this route in-process every
// minute, through Void's server `fetch`, so the work runs inside a request and can use
// Better Auth (`getAuth`) for X tokens. Void creates Better Auth only for requests.
//
// Only in-process calls are accepted: they carry a random token that exists only in
// this Worker isolate's memory (server/internal-request.ts). Anyone else gets a 404.
//
// Each run first fails deliveries stuck in "sending" (SPEC section 9), then sends due
// deliveries one at a time through `dispatchDelivery`, which owns all the status rules.
// Overlapping runs are safe because each delivery is claimed with a conditional update.

import { defineHandler } from "void";
import { getAuth } from "void/auth";
import { createDb } from "void/db";
import { env } from "void/env";
import { storage } from "void/storage";
import { isInternalRequest } from "../../server/internal-request.ts";
import {
  credentialSource,
  dispatchDelivery,
  failStuckDeliveries,
  findDueDeliveryIds,
} from "../../server/services/deliveries.ts";
import { getXAccessToken } from "../../server/services/x-token.ts";

// At most this many deliveries per run. Each Bluesky post makes two requests, so 5
// stays far below the Workers free plan's 50 external requests per run, and 5 a
// minute stays under Bluesky's 30 sign-ins per 5 minutes and X's 100 posts per 15
// minutes. A backlog drains over the following minutes.
const MAX_DELIVERIES_PER_RUN = 5;

export const POST = defineHandler(async (c) => {
  if (!isInternalRequest(c.req.raw)) return c.notFound();

  // Read from the primary database, never a replica that may lag behind
  // (SPEC section 9). The claim is a write, so it always goes to the primary anyway.
  const database = createDb(c.env.DB, { session: "first-primary" });
  const auth = getAuth(c);
  const source = credentialSource(database, env.CREDENTIALS_KEY, () =>
    getXAccessToken(database, auth.api),
  );

  const stuck = await failStuckDeliveries(database);
  const outcomes: Record<string, string> = {};
  for (const id of await findDueDeliveryIds(database, MAX_DELIVERIES_PER_RUN)) {
    outcomes[id] = await dispatchDelivery(database, storage, id, source);
  }
  return c.json({ stuck, outcomes });
});
