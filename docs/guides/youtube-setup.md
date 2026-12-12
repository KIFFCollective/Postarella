# Setting up Google (YouTube) for M8

This guide is for the Operator. It prepares everything M8 needs from Google, by hand,
before any M8 code is written. Do the steps in order.

What M8 will do (roadmap M8): connect a YouTube channel with Better Auth `linkSocial`
and the Google provider, ask for the one scope `youtube.upload` with offline access, and
upload videos with the YouTube Data API. Uploads default to `private`.

In short:

- The consent screen must **not** stay in **Testing**: its refresh tokens expire after
  7 days [1].
- You do **not** need Google's app verification for your own use [2], and you do
  **not** need a YouTube API audit to upload public videos within the default quota
  [3][4].
- The default quota is **100 uploads a day** [5].

Google and Cloudflare docs were checked on 2026-12-12. The pages showed no "last
updated" date. Google changes its console often, so a menu name may differ a little from
what is written here. Sources are listed at the bottom, numbered [1] to [20].

Addresses used below:

- Production: `https://postarella.kiff.website` (your own hostname if you deploy your
  own copy).
- Local development: `http://127.0.0.1:5173`.

---

## 1. Check you have a YouTube channel

Sign in to [youtube.com](https://www.youtube.com) with the Google account that should
publish, and make sure it has a channel. Create one if it does not. Without a channel
the API answers `youtubeSignupRequired` [6].

## 2. Create a Google Cloud project and enable the API

1. Open the [Google Cloud console](https://console.cloud.google.com) and create a
   project named "Postarella" [7].
2. With that project selected, open **APIs & Services**, then **Library**, search for
   **YouTube Data API v3** and click **Enable** [7].

You do not need an API key. Uploads use OAuth only.

## 3. Set up the consent screen

In the console, open **Google Auth platform** [8].

1. **Branding:** enter the app name ("Postarella"), a user support email and a
   developer contact email, and accept the API Services User Data Policy [8].
2. **Audience:** pick **External** [8]. (**Internal** exists only for Google Workspace
   organizations [9]. There is also a **Personal** type, see "Open questions".)
3. **Data Access:** click **Add or remove scopes**, add
   `https://www.googleapis.com/auth/youtube.upload`, and save [8][10]. The console
   groups scopes as non-sensitive, sensitive or restricted [8]; note which group this
   one is shown in.

### Testing or In production

| Publishing status | Refresh token                | Who can connect                  | Warning screen           |
| ----------------- | ---------------------------- | -------------------------------- | ------------------------ |
| Testing           | Expires after **7 days** [1] | Listed test users, up to 100 [9] | Yes [9]                  |
| In production     | No 7-day limit [1]           | Any Google account [9]           | Yes, until verified [11] |

4. On **Audience**, click **Publish app** so the status reads **In production** [9]. Do
   this **before** you connect Postarella. A token made while in Testing still expires,
   so reconnect if you connected too early.
5. Do not submit the app for verification.

A refresh token also stops working if it is unused for six months, if you remove the
app's access, or if more than 100 tokens are made for one account and client (the oldest
is dropped) [1].

## 4. Verification and audit: two different things

```mermaid
flowchart TD
    A[Consent screen] --> B{Only you and a few<br>people you know?}
    B -- Yes --> C[No app verification.<br>Click through the warning once]
    B -- No --> D[OAuth app verification]
    E[Uploads per day] --> F{100 or fewer?}
    F -- Yes --> G[No YouTube API audit]
    F -- No --> H[Audit and quota extension form]
```

**OAuth app verification** (Google Cloud) covers the consent screen.

- Apps asking for sensitive or restricted scopes must be verified, with exceptions that
  include personal use and fewer than 100 users [2][12].
- Unverified, the app shows "Google hasn't verified this app" and is capped at 100 new
  users in total [11]. When you connect, click **Advanced**, then continue to
  Postarella.
- If you ever need verification, Google asks for a home page on a verified domain, a
  privacy policy, a demo video and a reason for each scope [13].

**YouTube API audit** (YouTube) covers the API project.

- It is only needed for more than the default quota [3]. The form is
  [here](https://support.google.com/youtube/contact/yt_api_form).
- Uploads from unverified projects are no longer locked to private (changed on
  2 November 2026) [4]. SPEC section 11 still says they are; it is out of date.

## 5. Create the OAuth client

1. **Google Auth platform**, **Clients**, **Create client**. Application type: **Web
   application**. Name: "Postarella" [14].
2. Under **Authorized redirect URIs** add [14][15][16]:
   - `https://postarella.kiff.website/api/auth/callback/google`
   - `http://127.0.0.1:5173/api/auth/callback/google`

   Google requires HTTPS except for local addresses [14][15]. The address must match
   exactly: scheme, case and no trailing slash [15]. No JavaScript origin is needed,
   because the sign-in runs through the server.

3. Click **Create**, then copy the **Client ID** and **Client secret** straight into
   Infisical (step 6). The full secret is shown only once; if you lose it, add a new one
   [14].

Common snags:

- `redirect_uri_mismatch`: compare the address character by character. A change can
  take from 5 minutes to a few hours to apply [14].
- Google deletes OAuth clients that are inactive for six months, after an email warning
  30 days before [14].

## 6. Put the ID and secret in Infisical

Add these to Infisical, environment **prod**, folder **/postarella**:

| Name                   | Value (from)           | Secret? |
| ---------------------- | ---------------------- | ------- |
| `GOOGLE_CLIENT_ID`     | Client ID (step 5)     | No      |
| `GOOGLE_CLIENT_SECRET` | Client secret (step 5) | Yes     |

Notes:

- Do not paste the secret into chat or the repo.
- The names follow `X_CLIENT_ID` / `X_CLIENT_SECRET`: M8 sets up the provider in
  `auth.ts`, so Void's `AUTH_GOOGLE_*` names are not used. M8 declares both in `env.ts`
  as optional (set both or neither), then the agent runs `pnpm run deploy` (never plain
  `void deploy`).
- For local development, put the same values in `env/.env.local` (gitignored).
- Tokens are made when you click Connect and are stored encrypted in the database, not
  in Infisical.

## What M8 has to handle

For the agent that builds M8; nothing to do by hand.

- **Refresh token:** set `accessType: "offline"` and `prompt: "select_account consent"`.
  Google returns a refresh token only on first consent otherwise [15][16].
- **Privacy:** always send `status.privacyStatus`. Left out, it means `public` [17].
- **Upload warning:** API Terms section 9.1 requires set wording on the screen where the
  user clicks "upload", beginning "By clicking 'upload,' you certify that...", with a
  link to the YouTube Terms of Service. Copy the full text from the source [18].
- **Made for Kids:** the same section requires letting the user mark a video as made for
  kids before upload, or telling them to declare it on YouTube [18]. The roadmap does
  not list this yet. A scheduled upload through `schedule_post` also needs a decision on
  where the warning and this choice appear.
- **Quota:** `videos.insert` has its own bucket, 1 unit a call, by default 100 calls a
  day [5][17]. A channel also has its own daily upload limit (`uploadLimitExceeded`),
  separate from the API quota [6].
- **Upload:** use a resumable session and send the file in one request. Google
  discourages chunks. To resume, ask for the stored range; an expired session URL
  returns 404 and needs a new session [19].

## Open questions

### Largest video size

YouTube accepts up to 256 GiB [17], so the limit is Postarella's choice. The hard part is
getting the file into R2.

| Option                          | How                                                         | Cost                                             |
| ------------------------------- | ----------------------------------------------------------- | ------------------------------------------------ |
| **Under 100 MB** (recommended)  | One request to the Worker, streamed into R2                 | Smallest change. Short or compressed videos only |
| R2 multipart through the Worker | Browser sends equal parts of at least 5 MiB [20]            | Upload state, retries and cleanup to write       |
| Presigned upload straight to R2 | Browser `PUT`s to R2, up to about 5 GiB in one request [20] | S3 access keys as new secrets, and CORS setup    |

**Recommendation:** start with a limit of **90 MB**. Cloudflare rejects request bodies
over 100 MB on Free and Pro zones [20], and 90 leaves room for form overhead. The video
must be streamed to R2: today's image upload holds the whole file in memory and stops at
20 MiB, so it cannot be reused as is. Add multipart later if real videos do not fit.

**For the maintainer:** is 90 MB enough for the videos you expect to post?

### Personal audience type

Google also offers a **Personal** user type: only the Google account that created the
project can connect, with no verification, no warning screen and no 7-day expiry [9][2].
It cannot be changed to External later [9], and the docs do not say how it treats a
channel on a Brand Account. This guide uses **External** and **In production**, which
the roadmap expects. Choose Personal only if the project's own account owns the channel.

## What the docs left unclear

- Whether `youtube.upload` is labelled sensitive or restricted: the scope list does not
  say [10]. Check step 3.
- The **Personal** type setup screens were not checked.
- Whether resuming an upload counts against the 100 a day.

## Sources

Checked 2026-12-12.

1. OAuth 2.0, refresh token expiry:
   https://developers.google.com/identity/protocols/oauth2#expiration
2. When verification is not needed: https://support.google.com/cloud/answer/13464323
3. Quota and compliance audits:
   https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits
4. YouTube Data API revision history:
   https://developers.google.com/youtube/v3/revision_history
5. Quota costs: https://developers.google.com/youtube/v3/determine_quota_cost
6. API errors: https://developers.google.com/youtube/v3/docs/errors
7. Getting started: https://developers.google.com/youtube/v3/getting-started
8. Configure the consent screen:
   https://developers.google.com/workspace/guides/configure-oauth-consent
9. App audience: https://support.google.com/cloud/answer/15549945
10. OAuth scopes: https://developers.google.com/identity/protocols/oauth2/scopes#youtube
11. Unverified apps: https://support.google.com/cloud/answer/7454865
12. OAuth app verification: https://support.google.com/cloud/answer/13463073
13. Verification requirements: https://support.google.com/cloud/answer/13464321
14. Manage OAuth clients: https://support.google.com/cloud/answer/15549257
15. OAuth 2.0 for web server apps:
    https://developers.google.com/identity/protocols/oauth2/web-server
16. Better Auth Google provider: https://better-auth.com/docs/authentication/google
17. videos.insert: https://developers.google.com/youtube/v3/docs/videos/insert
18. API Services Terms, section 9.1:
    https://developers.google.com/youtube/terms/api-services-terms-of-service
19. Resumable uploads:
    https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol
20. Cloudflare: Workers limits https://developers.cloudflare.com/workers/platform/limits/ ;
    R2 limits https://developers.cloudflare.com/r2/platform/limits/ ; presigned URLs
    https://developers.cloudflare.com/r2/api/s3/presigned-urls/
