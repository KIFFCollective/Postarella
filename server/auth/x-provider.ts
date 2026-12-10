// SPDX-License-Identifier: AGPL-3.0-or-later
// Better Auth settings for the X (Twitter) provider, used only to link the owner's X
// account for posting, never to sign in.
//
// Differences from Better Auth's defaults, and why:
//   - Scopes: only what posting needs (SPEC section 7.3). The default list includes
//     `users.email`, which Postarella does not need.
//   - getUserInfo: one GET /2/users/me call instead of two. X charges per user read.
//     It returns a placeholder email, so X can never match the owner's email and
//     sign anyone in.
//   - refreshAccessToken: our own, so a refused refresh token can be recorded as
//     "reconnect X". Better Auth hides the reason behind FAILED_TO_GET_ACCESS_TOKEN.
//
// Sources (checked 2026-12-03): docs.x.com OAuth 2.0 authorization code flow and the
// token exchange guide (refresh tokens are single-use, about 6 months).

import type { TwitterOption, TwitterProfile } from "better-auth/social-providers";

export const X_TOKEN_URL = "https://api.x.com/2/oauth2/token";
export const X_SCOPES = [
  "tweet.read",
  "tweet.write",
  "users.read",
  "media.write",
  "offline.access",
];

export interface XProviderOptions {
  clientId: string;
  clientSecret: string;
  /** Called with the X username when the owner links an account. */
  onConnected: (username: string) => Promise<void>;
  /** Called after every successful refresh. */
  onRefreshed: () => Promise<void>;
  /** Called when X refuses the refresh token, so the owner must reconnect. */
  onRefreshRejected: () => Promise<void>;
}

interface XTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

export function xProvider(options: XProviderOptions): TwitterOption {
  return {
    clientId: options.clientId,
    clientSecret: options.clientSecret,
    disableDefaultScope: true,
    scope: X_SCOPES,
    // X is linked to the owner, never used to create an account.
    disableImplicitSignUp: true,
    disableSignUp: true,

    async getUserInfo(token) {
      const response = await fetch("https://api.x.com/2/users/me", {
        headers: { Authorization: `Bearer ${token.accessToken}` },
      });
      if (!response.ok) return null;
      const profile = (await response.json()) as TwitterProfile;
      const { data } = profile;
      await options.onConnected(data.username);
      return {
        user: {
          // Better Auth takes the account id from the profile (`data.id`).
          name: data.name,
          // Never a real address: see the note at the top of this file.
          email: `${data.id}@x.postarella.invalid`,
          emailVerified: false,
        },
        data: profile,
      };
    },

    async refreshAccessToken(refreshToken) {
      const response = await fetch(X_TOKEN_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${btoa(`${options.clientId}:${options.clientSecret}`)}`,
        },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
      });
      // X answers 400 (or 401) when the refresh token is spent, revoked or expired.
      // Anything else (5xx, rate limits) is temporary and leaves X marked healthy.
      if (response.status === 400 || response.status === 401) {
        await options.onRefreshRejected();
        throw new Error(`X refused the refresh token (${response.status}).`);
      }
      if (!response.ok) {
        throw new Error(`X token refresh failed (${response.status}).`);
      }
      const body = (await response.json()) as XTokenResponse;
      await options.onRefreshed();
      return {
        accessToken: body.access_token,
        refreshToken: body.refresh_token,
        accessTokenExpiresAt: new Date(Date.now() + (body.expires_in ?? 7200) * 1000),
        scopes: body.scope?.split(" "),
      };
    },
  };
}
