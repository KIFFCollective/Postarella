// Better Auth configuration, extended from Void's defaults.
//
// Void creates the Better Auth instance per request and mounts it at /api/auth.
// We add:
// - the single-owner rule (see server/owner.ts)
// - the OAuth 2.1 provider for MCP clients such as Claude (`mcp()` + `jwt()`)

import { defineAuth } from "void/auth";
import { jwt } from "better-auth/plugins";
import { mcp } from "@better-auth/mcp";
import { assertNoOwnerYet } from "./server/owner.ts";
import { mcpResourceUrl } from "./server/mcp-resource.ts";

export default defineAuth(({ defaults, request }) => ({
  ...defaults,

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
    mcp({
      loginPage: "/sign-in",
      consentPage: "/consent",
      // Tokens are bound to this URL (the token audience). It follows the request's
      // origin, so local dev and each deploy get their own resource.
      resource: mcpResourceUrl(request.url),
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
