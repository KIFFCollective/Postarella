// The dispatcher: every minute, send the deliveries whose time has come.
//
// Each run first fails deliveries stuck in "sending" (SPEC section 9), then sends
// due deliveries one at a time through `dispatchDelivery`, which owns all the
// status rules. Overlapping runs are safe because each delivery is claimed with a
// conditional update before it is sent.

import { defineScheduled } from "void";
import { createDb } from "void/db";
import { env as appEnv } from "void/env";
import {
  dispatchDelivery,
  failStuckDeliveries,
  findDueDeliveryIds,
} from "../server/services/deliveries.ts";

export const cron = "* * * * *";

// At most this many deliveries per run. Each Bluesky post makes two requests, so 5
// stays far below the Workers free plan's 50 external requests per run, and 5 a
// minute stays under Bluesky's 30 sign-ins per 5 minutes. A backlog drains over
// the following minutes.
const MAX_DELIVERIES_PER_RUN = 5;

export default defineScheduled(async (_controller, env) => {
  // Read from the primary database, never a replica that may lag behind
  // (SPEC section 9). The claim is a write, so it always goes to the primary anyway.
  const database = createDb(env.DB, { session: "first-primary" });

  const stuck = await failStuckDeliveries(database);
  if (stuck > 0) console.warn(`Marked ${stuck} stuck deliveries as failed.`);

  const ids = await findDueDeliveryIds(database, MAX_DELIVERIES_PER_RUN);
  for (const id of ids) {
    const outcome = await dispatchDelivery(database, id, appEnv.CREDENTIALS_KEY);
    console.log(`Delivery ${id}: ${outcome}.`);
  }
});
