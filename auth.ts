// SPDX-License-Identifier: AGPL-3.0-or-later
// Better Auth configuration, extended from Void's defaults.
//
// Void creates the Better Auth instance per request and mounts it at /api/auth.
// We add:
// - the single-owner rule (see server/owner.ts)
// - the OAuth 2.1 provider for MCP clients such as Claude (`mcp()` + `jwt()`)
// - X, linked to the owner for posting, only when its app credentials are set (X is
//   optional at deploy time, SPEC section 17 item 2)
// - encrypted storage of linked OAuth tokens (SPEC section 17 item 3)
// - `refreshLock`, which stops two requests refreshing X's single-use refresh token
//   at once (server/auth/refresh-lock.ts)

import { defineAuth } from "void/auth";
import { jwt } from "better-auth/plugins";
import { mcp } from "@better-auth/mcp";
import { assertNoOwnerYet } from "./server/owner.ts";
import { mcpResourceUrl } from "./server/mcp-resource.ts";
import { db } from "void/db";
import { refreshLock } from "./server/auth/refresh-lock.ts";
import { xProvider } from "./server/auth/x-provider.ts";
import { isInternalRequest } from "./server/internal-request.ts";
import { recordXConnected, setXHealthy, X_PROVIDER_ID } from "./server/services/x-connection.ts";

export default defineAuth(({ defaults, request, env }) => ({
  ...defaults,

  socialProviders: {
    ...defaults.socialProviders,
    ...xProviderIfConfigured(env),
  },

  account: {
    ...defaults.account,
    // Linked tokens (X) are encrypted with BETTER_AUTH_SECRET before they are stored.
    encryptOAuthTokens: true,
    accountLinking: {
      ...defaults.account?.accountLinking,
      // X never shares a verified email that matches the owner's, so linking it needs
      // both settings. X cannot sign anyone in: its user info carries a placeholder
      // email, and the provider refuses sign-up (server/auth/x-provider.ts).
      trustedProviders: [X_PROVIDER_ID],
      allowDifferentEmails: true,
    },
  },

  databaseHooks: {
    user: {
      create: {
        // Runs before every user insert, whichever sign-up path triggered it.
        before: async (user, ctx) => {
          await assertNoOwnerYet(async () => {
            if (!ctx) throw new Error("No auth context: cannot verify the owner rule.");
            return ctx.context.adapter.count({ model: "user" });
          });
          return { data: user };
        },
      },
    },
  },

  // Keep rate limit counts (sign-in attempts, client registrations) in the database,
  // so every Worker instance shares one count per client IP. The default keeps a
  // separate count in each instance's memory. Costs one D1 write per auth request.
  rateLimit: {
    ...defaults.rateLimit,
    storage: "database",
  },

  // The JWT plugin has its own /token route, which clashes with the OAuth token
  // endpoint. Better Auth's OAuth provider docs disable it.
  disabledPaths: ["/token"],

  plugins: [
    ...(defaults.plugins ?? []),
    jwt(),
    refreshLock(),
    mcp({
      loginPage: "/sign-in",
      consentPage: "/consent",
      // Tokens are bound to this URL (the token audience). It follows the request's
      // origin, so local dev and each deploy get their own resource.
      resource: mcpResourceUrl(resourceOrigin(request)),
      // Clients register themselves with Dynamic Client Registration (DCR). Open
      // registration only creates a client record; nothing can be done with it
      // until the owner signs in and approves the consent screen.
      // CIMD is the newer option; see research item R1 in docs/roadmap/v1.md.
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      // Some MCP clients omit `application_type` and use a localhost callback.
      // "infer" treats those as native apps instead of rejecting them.
      clientRegistrationDefaultApplicationType: "infer",
    }),
  ],
}));

/**
 * The origin the MCP resource URL is built from. Requests from the cron reach the app
 * in-process with Void's fallback origin `http://worker.local`, and the MCP plugin
 * refuses plain http outside localhost. Those requests never use MCP OAuth, so they
 * get an https placeholder instead.
 */
function resourceOrigin(request: Request): string {
  return isInternalRequest(request) ? "https://worker.local" : request.url;
}

/** The X provider when X_CLIENT_ID and X_CLIENT_SECRET are both set, else nothing. */
function xProviderIfConfigured(env: Record<string, unknown>) {
  const clientId = env.X_CLIENT_ID;
  const clientSecret = env.X_CLIENT_SECRET;
  if (typeof clientId !== "string" || typeof clientSecret !== "string") return {};
  if (clientId === "" || clientSecret === "") return {};
  return {
    [X_PROVIDER_ID]: xProvider({
      clientId,
      clientSecret,
      onConnected: (username) => recordXConnected(db, username),
      onRefreshed: () => setXHealthy(db, true),
      onRefreshRejected: () => setXHealthy(db, false),
    }),
  };
}
