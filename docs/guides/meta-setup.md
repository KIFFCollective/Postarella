# Setting up Meta (Facebook Page and Instagram) for M7

This guide is for the Operator. It prepares everything M7 needs from Meta, by hand,
before any M7 code is written. Do the steps in order. Step 7 is a test that must pass
before M7 goes further (roadmap M7, first task).

What was decided (DECISIONS 2026-12-07, R2):

- Postarella supports both ways to sign in: **Facebook Login for Business** (one Page
  token posts to the Page and to the Instagram account linked to it) and **Instagram
  Login** (for an Instagram account without a Page).
- Instagram takes **JPEG only**. Other formats are refused at schedule time.
- The app is used only by people who have a role on it, so it should need **no App
  Review and no Business Verification**. Step 7 proves this.

Meta docs were checked on 2026-12-08. None of the pages showed a "last updated" date.
Meta changes its dashboard often, so a menu name may differ a little from what is
written here. Sources are listed at the bottom, numbered [1] to [13].

Addresses used below:

- Production: `https://postarella.kiff.website` (the domain must be live before you enter it in Meta, and it did not resolve when this guide was written).
- Local development: `http://127.0.0.1:5173` (the README already uses `127.0.0.1`
  rather than `localhost` for X)

---

## 1. Create (or pick) a Facebook Page for KIFF

Time and pain: 10 minutes. Easy.

Facebook Login for Business posts as a Page, so you need a Page you manage. If KIFF
already has a Page and you are an admin of it (full control), skip to step 2.

1. On a computer, sign in to [facebook.com](https://www.facebook.com) with your own
   personal account.
2. In the left menu click **Pages**, then **Create page** [12].
3. Pick **Public page** and click **Next**, then **Get started**.
4. Enter the Page name (for example "KIFF") and a category, then click **Create Page**.
5. Add a profile photo and cover photo if you like. Skip WhatsApp. Click **Done**.

What to expect: the Page opens and you can switch to it with your profile photo
(top right), **See all profiles**.

Common snags:

- Facebook may ask you to confirm your identity or phone number before it lets a new
  account create Pages. Use your real, long-standing account.
- You need **full control** of the Page (in Page settings, **Page access**). Posting
  through the API needs the `CREATE_CONTENT` task on the Page [7], which full control
  includes. Someone with only "task access" may not get it.

## 2. Make the Instagram account professional, public, and linked to the Page

Time and pain: 10 to 20 minutes. Easy, but the menus move around.

Both login paths need an Instagram **professional** account, either **Business** or
**Creator**. Personal accounts are not supported [8][9]. The account must be
**public** [3].

### 2a. Switch to a professional account

Meta's Help Center pages for this did not load when checked, so these steps come from
the Instagram app itself:

1. In the Instagram app, open your profile and tap the menu (three lines, top right).
2. Tap **Settings and activity**, then **Account type and tools** (sometimes shown as
   **For professionals**).
3. Tap **Switch to professional account**, pick a category, then pick **Business** or
   **Creator**. Either works for posting. Business is the usual choice for KIFF.

### 2b. Make it public

1. In **Settings and activity**, open **Account privacy**.
2. Turn **Private account** off.

A professional account is public by default [12], but check anyway.

### 2c. Link it to the Facebook Page

Only needed for the Facebook Login for Business path. Instagram Login works without a
Page [8], but link it anyway so both paths can be tested with one account.

1. On a computer, on Facebook, click your profile photo (top right), **See all
   profiles**, and pick the KIFF Page.
2. Click the Page's profile photo (top right), then **Settings & privacy**, then
   **Settings**.
3. Under **Permissions**, click **Linked accounts**, then **Instagram**, then
   **Connect account**, and sign in to Instagram when asked [12].

What to expect: the Page's **Linked accounts** shows the Instagram account.

Common snags:

- If the Page belongs to a business portfolio and the Instagram account is still
  personal, linking will ask you to switch it to professional, and it becomes public
  [12].
- An Instagram account can be linked to only one Page. If it is already linked to an
  old Page, unlink it there first.

## 3. Create a Meta developer account (if you do not have one)

Time and pain: 5 to 10 minutes. Easy if your Facebook account already has a phone
number.

1. While signed in to Facebook, go to
   [developers.facebook.com/async/registration](https://developers.facebook.com/async/registration)
   (or click **Get Started** on developers.facebook.com) [4].
2. Click **Next** to accept the Platform Terms and Developer Policies.
3. Enter a phone number and email address. Meta sends a confirmation code to both [4].
   Enter the codes.
4. Pick an occupation. You land on the App Dashboard.

What to expect: [developers.facebook.com/apps](https://developers.facebook.com/apps)
shows "My Apps", empty.

Common snags:

- The register page asks for a phone number and an email, but does not mention a
  credit card or two-factor authentication [4]. Meta may still ask for two-factor
  authentication on your Facebook account before it allows admin actions. If it does,
  turn it on in Facebook **Settings & privacy**, **Accounts Center**, **Password and
  security**, **Two-factor authentication**.
- A phone number already used by another developer account can be refused. Use your
  own mobile number.
- You can hold a developer or admin role on at most **15 apps** that are not connected
  to a verified business. Archived apps count [3][5]. Delete old test apps if you hit
  this.

## 4. Create a Business-type Meta app and add both login products

Time and pain: 30 to 45 minutes. The hardest step. The dashboard is confusing and the
docs name menus that do not always match it.

### 4a. Create the app

1. Go to [developers.facebook.com/apps](https://developers.facebook.com/apps) and click
   **Create App** (top right) [3][5].
2. Enter the app name ("Postarella") and a contact email. Click **Next**.
3. Use case: select **Other**, then **Next** [3]. (Meta's own Instagram guide says
   "Other". Do not pick a Page or Facebook Login use case here; those make a
   different app type.)
4. App type: select **Business**, then **Next** [3]. The Instagram product only appears
   in Business apps: "Your app must be a business type app to be able to add the
   Instagram product" [3].
5. Business portfolio: choose **I don't want to connect a business portfolio yet** [5].
   You only need one for data you do not own or manage [5].
6. Click through to **Go to dashboard**.

### 4b. Note the App ID and App Secret

1. In the left menu open **App settings**, then **Basic**.
2. Copy the **App ID** and click **Show** next to **App Secret** (it asks for your
   Facebook password) [6]. These are the values for `FACEBOOK_CLIENT_ID` and
   `FACEBOOK_CLIENT_SECRET` (step 6).
3. On the same page, fill in **Privacy Policy URL** and **App domains**
   (`postarella.kiff.website`) if the dashboard asks. A plain page on
   the Worker is enough for an app only you use.

### 4c. Add Facebook Login for Business

1. In the left menu click **Add product** (or the dashboard's product list) and click
   **Set up** on **Facebook Login for Business**.
2. Open **Facebook Login for Business**, then **Settings**. Under **Client OAuth
   settings** make sure **Client OAuth login**, **Web OAuth login**, **Enforce HTTPS**
   and **Use Strict Mode for redirect URIs** are on. Strict Mode is required for all
   apps and needs an exact match [6].
3. In **Valid OAuth Redirect URIs** add:
   - `https://postarella.kiff.website/api/auth/callback/facebook`
   - `http://127.0.0.1:5173/api/auth/callback/facebook` (see the note on local
     development below)

   Click **Save changes**.

4. Open **Facebook Login for Business**, then **Configurations**, and click
   **Create configuration** [1].
5. Name it "Postarella posting".
6. Access token type: **User access token** [1]. (System-user tokens are for Tech
   Providers serving other businesses.) If asked for a login variation, pick
   **General**.
7. Assets: pick **Pages** and **Instagram accounts** if the screen offers asset types.
8. Permissions: tick these, and nothing else:

   | Permission                  | Why                                                            |
   | --------------------------- | -------------------------------------------------------------- |
   | `pages_show_list`           | List the Pages you manage, to find the KIFF Page               |
   | `pages_read_engagement`     | Read the Page and its posts (needed with `pages_manage_posts`) |
   | `pages_manage_posts`        | Post to the Page                                               |
   | `pages_manage_engagement`   | Post thread parts as comments on the Page post                 |
   | `instagram_basic`           | Read the linked Instagram account                              |
   | `instagram_content_publish` | Post to the linked Instagram account                           |
   | `instagram_manage_comments` | Post thread parts as comments on Instagram                     |
   | `business_management`       | Only if the dashboard says it is needed with the Page ones     |

   Sources: [7][9][10][11]. If the Page role came through a business portfolio, Meta
   also wants `ads_read` [9]; you should not need it with a Page you made yourself.

9. Click **Create**. Meta shows a **Configuration ID** [1]. Copy it. This is
   `FACEBOOK_CONFIG_ID`. The sign-in link sends `config_id` in place of `scope` [1],
   and Better Auth's Facebook provider already has a `configId` option.

### 4d. Add Instagram (both setups)

1. On the dashboard, find the **Instagram** product and click **Set up** [3]. **API
   setup with Instagram login** is added automatically [3].
2. Open **Instagram**, **API setup with Instagram login**, section **3. Set up
   Instagram business login**, and click **Business login settings** [2].
3. Copy the **Instagram app ID** and **Instagram app secret** [2]. These are
   **different** from the Meta App ID and secret in 4b. They are the values for
   `INSTAGRAM_CLIENT_ID` and `INSTAGRAM_CLIENT_SECRET`.
4. In **OAuth redirect URIs** add:
   - `https://postarella.kiff.website/api/auth/callback/instagram`
   - `https://postarella.kiff.website/api/auth/oauth2/callback/instagram`
   - `http://127.0.0.1:5173/api/auth/callback/instagram`

   Save. Better Auth has no built-in Instagram provider, so M7 may use its generic
   OAuth plugin, whose callbacks live under `/api/auth/oauth2/callback/`. Listing both
   saves a second trip. The build will remove whichever is unused from this guide.

5. Permissions for this path are asked for in the sign-in link, not in the dashboard:
   `instagram_business_basic`, `instagram_business_content_publish` and
   `instagram_business_manage_comments` [2]. Nothing to tick here.
6. Back in **Instagram**, also open **API setup with Facebook login**. Meta's guide
   says to use it for an Instagram account linked to a Page [3]. Follow any "add
   permissions" prompt there; it uses the Facebook Login for Business configuration
   from 4c.

### Redirect URL pattern

Postarella's callbacks follow Better Auth's pattern: `/api/auth/callback/{provider}`
(X uses `/api/auth/callback/twitter`, see README "Setting up X"). Facebook uses
provider ID `facebook`; Instagram uses `instagram`.

### Local development

- Meta's docs do not say whether `http://` redirects to `127.0.0.1` or `localhost` are
  allowed. **Enforce HTTPS** suggests not [6]. If Meta refuses the `http://` address
  when you save, leave it out: M7 can test sign-in on production only, as M3 did for X.
- Local development values go in `env/.env.local` (gitignored), not in Infisical
  production. Use the same app; Meta allows several redirect URIs.

Common snags for step 4:

- **Use case greyed out:** some use cases cannot be combined [5]. Pick **Other** only.
- **No Instagram product:** the app is not a Business app. Make a new one; the type
  cannot be changed.
- **No "Facebook Login for Business":** it appears only in Business apps. Classic
  "Facebook Login" has the same redirect URI box under **Facebook Login**, **Settings**
  [13], but has no configuration ID.
- **Redirect URI mismatch later:** the dashboard may add a trailing slash to a URI
  [2]. Check each saved URI ends in `/facebook` or `/instagram`, with no slash.
- **Instagram secret mixed up with the Meta secret:** they look alike. Label them as
  you copy them.

## 5. Add your accounts under App Roles

Time and pain: 10 minutes, plus waiting for an invite to show up. Mildly fiddly.

The app works for people with a role on it without App Review [1][2]. You, as the
creator, are already an **Administrator**. Check, and add the Instagram account:

1. In the left menu open **App roles**, then **Roles** [3][5].
2. Confirm your Facebook account is listed as **Administrator**. Your account must
   also be an admin (full control) of the KIFF Page from step 1.
3. Add the Instagram account as an **Instagram Tester**: click **Add People** (or
   **Add Instagram testers**), pick **Instagram Tester**, and enter the Instagram
   username. The same option sits in **Instagram**, **API setup with Instagram login**
   [3]. The account must be public [3].
4. Accept the invite on Instagram. Meta's docs do not say where; it is usually on
   the web at [instagram.com](https://www.instagram.com): **Settings**, **Apps and
   websites**, **Tester invites**, then **Accept**.
5. Back in **Instagram**, **API setup with Instagram login**, section **1. Generate
   access tokens**, click **Add account** and sign in to Instagram when asked [3]. The
   account then appears in the list with a **Generate token** button (used in step 7).

What to expect: **App roles**, **Roles** lists you as Administrator and the Instagram
account as Instagram Tester (accepted, not pending).

Common snags:

- The tester invite can take a few minutes to appear on Instagram, and may not show in
  the mobile app. Use a computer.
- Other people who should connect accounts need their own role (Administrator,
  Developer or Tester). Administrator, Developer and Analytics roles need a Meta
  developer account [5]. Apps not linked to a business allow up to 50 testers [5].

## 6. Put the IDs and secrets in Infisical

Time and pain: 5 minutes. Easy.

Add these to Infisical, environment **prod**, folder **/postarella**, with the exact
names below. They follow the `X_CLIENT_ID` / `X_CLIENT_SECRET` pattern, named after
the Better Auth provider IDs (`facebook`, `instagram`), which are also Postarella's
network names.

| Name                      | Value (from)                                                    | Secret? |
| ------------------------- | --------------------------------------------------------------- | ------- |
| `FACEBOOK_CLIENT_ID`      | Meta **App ID** (step 4b)                                       | No      |
| `FACEBOOK_CLIENT_SECRET`  | Meta **App Secret** (step 4b)                                   | Yes     |
| `FACEBOOK_CONFIG_ID`      | Facebook Login for Business **Configuration ID** (step 4c)      | No      |
| `INSTAGRAM_CLIENT_ID`     | **Instagram app ID** from Business login settings (step 4d)     | No      |
| `INSTAGRAM_CLIENT_SECRET` | **Instagram app secret** from Business login settings (step 4d) | Yes     |

Notes:

- Do not paste the secrets into chat or the repo. Put them straight into Infisical.
- `MEDIA_LINK_KEY` (the key for signed image links Instagram fetches) is made by the
  agent during M7 with `pnpm run secrets gen MEDIA_LINK_KEY`. You do not add it.
- The M7 build declares all five in `env.ts` as optional, as with X: set both of a
  pair or neither. Then the agent runs `pnpm run deploy` (never plain `void deploy`).
- Nothing else from Meta is needed. Tokens are made when you click Connect on the
  Connections page and are stored encrypted in the database, not in Infisical.

## 7. The test: one post visible to a signed-out browser

Time and pain: 30 minutes. Fiddly the first time, but no code needed.

This settles the open question from R2: Meta's Instagram guide says "Instagram
requires successful completion of the App Review process before your app can access
live data" [3], while the access level and login pages say Standard Access covers
accounts with a role [2]. M7 stops here if either post is not visible signed out.

You need one JPEG image at a public `https://` address (Instagram fetches it itself
and takes JPEG only [8]). A file in any public web space you control works.

### 7a. Facebook Page and Instagram through Facebook Login

Use the Graph API Explorer:
[developers.facebook.com/tools/explorer](https://developers.facebook.com/tools/explorer).

1. At the top right, pick the **Postarella** app.
2. Under **User or Page**, pick **Get User Access Token** and add the permissions from
   step 4c. Approve the dialog, and choose the KIFF Page and the Instagram account
   when asked.
3. Run `GET me/accounts`. Find the KIFF Page; note its `id` and `access_token`
   (the Page token). Check its `tasks` include `CREATE_CONTENT` [7].
4. Under **User or Page**, switch to the KIFF Page (this uses the Page token).
5. Facebook: `POST {page-id}/photos` with fields `url` = your JPEG address,
   `message` = "Postarella test", `alt_text_custom` = "Test image" [10]. Note the
   `post_id` in the reply.
6. Instagram: `GET {page-id}?fields=instagram_business_account` gives the Instagram
   user ID. Then `POST {ig-user-id}/media` with `image_url` = your JPEG address,
   `caption` = "Postarella test", `alt_text` = "Test image" [8]. Note the container
   `id`.
7. `GET {container-id}?fields=status_code` until it says `FINISHED` (usually seconds).
8. `POST {ig-user-id}/media_publish` with `creation_id` = the container ID [8].
9. `GET {media-id}?fields=permalink` gives the Instagram post address.

### 7b. Instagram through Instagram Login

1. In **Instagram**, **API setup with Instagram login**, section **1. Generate access
   tokens**, click **Generate token** next to the account and copy the token. Keep it
   out of chat and files; it is a password for the account.
2. Repeat 7a steps 6 to 9 against `https://graph.instagram.com` with that token
   (`POST /me/media`, then `/me/media_publish`), for example with curl. Use a
   different caption ("Postarella test 2") so the two posts are easy to tell apart.

### 7c. Check signed out

1. Open a private (incognito) browser window where you are not signed in to Facebook
   or Instagram.
2. Open the Page post (`https://www.facebook.com/{post_id}`) and both Instagram post
   addresses.
3. **Pass:** all three show the image and caption. **Fail:** "content isn't
   available", a sign-in wall that differs from a normal public post, or the post is
   missing from the Page or profile.
4. Delete the test posts afterwards if you like.
5. Tell the agent the result. On a pass, M7 continues. On a fail, record what you
   saw; App Review or a mode switch would then be needed, which is a new decision.

Common snags for step 7:

- Instagram sometimes shows a sign-in prompt to all signed-out visitors after a few
  views. That is not a fail if the post itself showed first.
- `media` errors that the image could not be fetched: the address is not public, is
  not plain `https://`, redirects oddly, or is not a JPEG [8].
- Instagram limits posts made through the API in 24 hours. The docs say 100 in one
  place and 50 in another [8]. A test needs only two.

---

## What the docs left unclear

- **App Review for Instagram:** "Create an Instagram app" says App Review is needed
  "before your app can access live data" [3]; the login page says Standard Access is
  enough for accounts you own or manage and added to the app [2]. Step 7 decides it.
- **Where the redirect URIs live for Facebook Login for Business:** Meta's docs name
  only the classic **Facebook Login**, **Settings**, **Valid OAuth redirect URIs**
  [6][13]. The Business app's **Facebook Login for Business**, **Settings** page is
  expected to have the same box.
- **`http://` for local development:** not mentioned for either login [2][6].
- **Page permission name:** the Pages API getting started page lists
  `pages_manage_read_engagement` [7], while the reference pages and the Facebook Login
  for Business permission list use `pages_read_engagement`. Use the one the
  configuration screen offers.
- **Instagram Tester invite:** the docs say to add the account under **App roles**,
  **Roles** [3], but not how the invite is accepted.
- **Switching Instagram to professional, and making it public:** Instagram Help
  Center pages did not load during the check. Steps 2a and 2b follow the app.
- **Two-factor authentication:** not stated as required for developers or app admins
  [4][5].
- **Daily Instagram limit:** 100 or 50 posts in 24 hours, both on the same page [8].
  M7 reads `content_publishing_limit` instead.

## Sources

Checked 2026-12-08.

1. Facebook Login for Business:
   https://developers.facebook.com/docs/facebook-login/facebook-login-for-business
2. Business Login for Instagram:
   https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login
3. Create an Instagram app:
   https://developers.facebook.com/docs/instagram-platform/create-an-instagram-app
4. Register as a Meta developer: https://developers.facebook.com/docs/development/register
5. Create an app: https://developers.facebook.com/docs/development/create-an-app ; App
   roles: https://developers.facebook.com/docs/development/build-and-test/app-roles
6. Login security (Strict Mode, Enforce HTTPS, App Secret location):
   https://developers.facebook.com/docs/facebook-login/security
7. Pages API getting started: https://developers.facebook.com/docs/pages-api/getting-started
8. Instagram content publishing:
   https://developers.facebook.com/docs/instagram-platform/content-publishing
9. Instagram API with Facebook Login:
   https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login ;
   Instagram API with Instagram Login:
   https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login
10. Page photos: https://developers.facebook.com/docs/graph-api/reference/page/photos/
11. Comments: https://developers.facebook.com/docs/graph-api/reference/object/comments/ ;
    IG Media comments:
    https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-media/comments
12. Facebook Help: create a Page, https://www.facebook.com/help/104002523024878 ; link
    Instagram to a Page, https://www.facebook.com/help/1148909221857370
13. Manual login flow (redirect URI settings):
    https://developers.facebook.com/docs/facebook-login/guides/advanced/manual-flow

Also see `docs/research/r2-next-networks.md` (Meta section) and `docs/roadmap/v1.md`
(M7).
