// SPDX-License-Identifier: AGPL-3.0-or-later
// Server environment values, read through `env` from "void/env".
// Development values come from env/.env.schema (varlock). Production values live in
// Infisical prod:/postarella and reach the Worker through `pnpm run deploy`.
// See docs/TECH_STACK.md module 8.8.
import { defineEnv } from "void/env";
import { z } from "zod";

export default defineEnv({
  // AES-256-GCM key for credentials entered by hand (Bluesky app passwords, Mastodon
  // tokens). 32 bytes written as 64 hex characters. Replacing it makes every stored
  // credential unreadable, so it is made once and never rotated without a
  // re-encryption step.
  CREDENTIALS_KEY: z.string().regex(/^[0-9a-f]{64}$/, "must be 64 lowercase hex characters"),

  // The owner's X developer app (console.x.com, type Web App). Optional: without
  // them X is simply not connectable (SPEC section 17 item 2). Set both or neither.
  X_CLIENT_ID: z.string().min(1).optional(),
  X_CLIENT_SECRET: z.string().min(1).optional(),
});
