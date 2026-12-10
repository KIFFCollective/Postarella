// SPDX-License-Identifier: AGPL-3.0-or-later
// Browser-side Better Auth client for the dashboard pages.
//
// The OAuth provider client plugin matters during an OAuth login (for example when
// Claude connects): it attaches the signed OAuth request from the page URL to
// sign-in and consent calls, so the server can continue that flow afterwards.

import { createAuthClient } from "void/client";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";

export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [oauthProviderClient()],
});

/**
 * Better Auth answers sign-in and consent during an OAuth flow with a URL to go to
 * next (back to the OAuth client). Follow it, or fall back to the dashboard.
 */
export function followRedirect(data: unknown, fallback = "/"): void {
  const url =
    typeof data === "object" && data !== null && "url" in data && typeof data.url === "string"
      ? data.url
      : fallback;
  window.location.href = url;
}
