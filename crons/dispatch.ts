// SPDX-License-Identifier: AGPL-3.0-or-later
// Every minute, run the dispatcher. The work happens in routes/internal/dispatch.ts,
// called in-process through Void's server `fetch` (no network hop), because Better
// Auth, which holds the X tokens, only exists inside a request.

import { defineScheduled } from "void";
import { fetch } from "void/client";
import { internalHeaders } from "../server/internal-request.ts";

export const cron = "* * * * *";

export default defineScheduled(async () => {
  const result = await fetch("/internal/dispatch", { method: "POST", headers: internalHeaders() });
  const { stuck, outcomes } = result as { stuck: number; outcomes: Record<string, string> };
  if (stuck > 0) console.warn(`Marked ${stuck} stuck deliveries as failed.`);
  for (const [id, outcome] of Object.entries(outcomes)) console.log(`Delivery ${id}: ${outcome}.`);
});
