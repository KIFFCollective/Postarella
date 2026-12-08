# R2: Next networks (Discord, Meta, YouTube, Steam) and threads

Written 2026-12-07. This is research, not a build. The Operator chose the order of new
networks: Discord, then Facebook Page and Instagram together (Meta), then YouTube.
Steam is parked unless a path exists. The Operator also asked for threads (several
posts in a chain). Every fact below was read in official docs on 2026-12-07; the page
is named next to each fact and listed again under Sources. Nothing was posted, filed
or deployed.

## Summary

- **Discord: easy, do it first.** A channel webhook URL fits Postarella's owner-only
  model best: one secret, one channel, no bot, no review. Text up to 2000 characters,
  images with alt text (`description`, up to 1024 characters), 20 MiB per file. A
  webhook cannot publish (crosspost) in an announcement channel; that needs a bot.
- **Meta (Facebook Page and Instagram): possible for the owner with no App Review,
  but with more setup and two real risks.** One Business-type Meta app, used only by
  people with a role on it, needs neither App Review nor Business Verification.
  Instagram cannot post text alone, takes JPEG only, and fetches each image from a
  public URL, so Postarella needs a short-lived signed media URL. Risks: Meta's
  Instagram setup guide also says App Review is needed "to access live data", and the
  docs disagree on the daily Instagram limit (50 or 100). Both need a test before
  building.
- **YouTube: much easier than SPEC section 11 says, because Google changed the rules
  in 2026.** Since 2 November 2026, uploads from unverified (unaudited) API projects
  are no longer forced to private. Since June 2026 an upload costs 1 unit from its own
  bucket of 100 uploads a day; the old "about 1,600 units, about 6 a day" is gone.
- **YouTube community posts: not possible for Postarella today.** The Data API gained
  a `posts` resource on 16 November 2026, but only for "select launch partners
  (approved Google Cloud projects)". Google plans general availability in 2027. No
  application form is published.
- **Steam: no.** Steamworks has no documented API to create or publish announcements
  or events. `ISteamNews` is read only. Steam offers an outbound RSS feed of a game's
  news, not an inbound one. Keep Steam parked.
- **Threads: possible on Bluesky, Mastodon, Discord (as consecutive messages) and,
  with care, Facebook and Instagram (as comments). X is a risk:** since 23 February
  2026, self-serve API replies are only allowed when the original author "summoned"
  the replier, and the docs do not say whether replying to yourself counts.

## Discord

### Posting with a webhook

- Endpoint: `POST /webhooks/{webhook.id}/{webhook.token}`. Add `?wait=true` to get
  the created message back (with `id` and `channel_id`); without it the answer is
  `204 No Content` and Postarella could not record where the post went. (Webhook
  resource page.)
- Text: `content` "up to 2000 characters". Up to 10 embeds, but Postarella does not
  need them: Discord previews links by itself. (Webhook page, Message page.)
- Images: `multipart/form-data` with the files in `files[0]`, `files[1]` and so on,
  and the JSON in `payload_json`. The `attachments` array names each file by the same
  number and carries `description`, "description (alt text) for the file (max 1024
  characters)". (Webhook page; Reference page, Uploading Files.)
- Size: "The default limit is 20 MiB" per file. Create Message also says "The maximum
  request size when sending a message is 25 MiB"; the docs do not say whether that
  applies to webhooks, so Postarella should assume it does. No documented maximum
  number of files; Postarella's 4-image rule stays. (Reference page; Message page.)
- `flags` can set `SUPPRESS_EMBEDS` (4) to turn off link previews and
  `SUPPRESS_NOTIFICATIONS`. `allowed_mentions` should be set to parse nothing, so a
  post can never ping `@everyone` by accident. (Webhook page.)
- The webhook can edit, read and delete its own messages
  (`PATCH`/`GET`/`DELETE /webhooks/{id}/{token}/messages/{message.id}`). (Webhook
  page.)
- Post URL: the API docs do not document a message link format. The links people use,
  `https://discord.com/channels/{guild_id}/{channel_id}/{message_id}`, need the
  `guild_id`, which the Get Webhook with Token call returns. Treat the link format as
  unverified.

### Rate limits

- Limits are per route and must be read from headers (`X-RateLimit-Remaining`,
  `X-RateLimit-Reset-After`, `Retry-After` on 429). The docs give no fixed webhook
  numbers and say limits "should not be hard coded". Global limit: 50 requests per
  second. (Rate Limits page.)
- Invalid requests (401, 403, 429) are capped at "10,000 per 10 minutes" per IP before
  a temporary Cloudflare ban. Workers share outbound IPs, so Postarella must stop on
  the first 401, 403 or 404 instead of trying again. "If a webhook returns a 404
  status you should not attempt to use it again": Postarella should mark the
  connection as needing a new URL. (Rate Limits page.)
- One post is one request, whatever the number of images, so the 50-subrequest
  budget is no problem.

### Announcement channels and crossposting

- A `GUILD_ANNOUNCEMENT` channel (type 5) is one "that users can follow and crosspost
  into their own server". (Channel page.)
- Publishing a message to followers is `POST /channels/{channel.id}/messages/{message.id}/crosspost`.
  It "requires the `SEND_MESSAGES` permission, if the current user sent the message,
  or additionally the `MANAGE_MESSAGES` permission, for all other messages". (Message
  page.) It is a channel route with a bot token. No webhook route exists for it, and
  the docs mention no auto-publish option.
- So with a webhook alone, a post in an announcement channel appears in that channel
  but is not pushed to following servers until someone presses Publish. A webhook
  message is not sent by the bot user, so a bot would need `MANAGE_MESSAGES`.

### Webhook URL or bot token

Recommendation: **webhook URL**, pasted into an encrypted connection form like
Mastodon's token.

- It grants posting to one channel and nothing else Postarella needs. The docs say
  webhooks "do not require a bot user or authentication to use". (Webhook page.)
- A bot token is a login for a bot user across every server it joins. It needs a
  Discord application, an invite with permissions, and is a much bigger secret to
  hold for a one-owner tool.
- The `webhook.incoming` OAuth2 scope could create the webhook through a "Connect
  Discord" button, but it needs a Discord application and client secret per
  self-hoster, and "A new webhook is created each time". (OAuth2 page.) Pasting the
  URL from Server Settings, Integrations, Webhooks is simpler.
- Crossposting is the one thing a bot adds. Offer it later as an optional second
  field (bot token with `MANAGE_MESSAGES` in that channel) if the Operator wants it.

### Postarella notes

- No library needed: `fetch` with `FormData`.
- Discord needs all images in one multipart body, unlike the other adapters, which
  read one image at a time (DECISIONS 2026-12-07, M4). With 4 images at 20 MiB each,
  that could be 80 MiB in memory against a 128 MB Worker limit. Proposal: cap Discord
  images at 8 MiB each in `limits.ts` (25 MiB request limit, room for 3 large files),
  or test whether a `FormData` of R2-backed `Blob`s stays lazy in workerd. Flagged as
  a simplicity versus correctness tradeoff.
- `limits.ts`: 2000 characters (count by UTF-16 code units, as Discord does; VERIFY
  during the build), alt text 1024 characters.

## Meta: Facebook Page and Instagram

### Which login

There are three ways in, and Meta's own table lists them. (Instagram Platform
overview; Content Publishing page.)

| Path                                                                  | Needs a Facebook Page                           | Permissions to publish                                                                                                                                       | Token                                      |
| --------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Instagram API with Instagram Login (`graph.instagram.com`)            | No                                              | `instagram_business_basic`, `instagram_business_content_publish`                                                                                             | Instagram user token, 60 days, refreshable |
| Instagram API with Facebook Login for Business (`graph.facebook.com`) | Yes, the Instagram account must be linked to it | `instagram_basic`, `instagram_content_publish`, `pages_read_engagement` (plus `ads_management` or `ads_read` if the Page role came through Business Manager) | Page token                                 |
| "Unified Login"                                                       | No, but needs a business portfolio              | `instagram_basic`, `instagram_content_publish`                                                                                                               | Business system user token                 |

Facebook Page posting always needs Facebook Login and a Page token, with
`pages_manage_posts`, `pages_read_engagement` and `pages_show_list`, and the user
must be able to do the `CREATE_CONTENT` task on the Page. (Page Photos reference; Page
Feed reference. The Pages "posts" guide lists a slightly different set of permissions;
the reference pages are used here.)

Recommendation: **Facebook Login for Business, one connection for both networks.**
The owner signs in once, Postarella stores one long-lived Page token, and that token
posts to the Page and to the Instagram account linked to it. A long-lived Page token
made from a long-lived user token "do[es] not have an expiration date" (Get Long-Lived
Tokens page), so there is no refresh to run. Fallback for owners with no Page:
Instagram Login, with a daily refresh (below). Ask the Operator which to build first.

### Accounts, app type, review and verification

- Instagram: only professional accounts, "business or creator". Personal accounts are
  not supported. (Overview.)
- The app must be a **Business** type app: "Your app must be a business type app to
  be able to add the Instagram product." (Create an Instagram app.) Business apps "do
  not have app modes and instead rely exclusively on access levels". (App types page.)
- Standard Access is for "apps that will only be used by people who have roles on
  them". (Access levels page.)
- App Review: "If your app will only be used by app users who have a Role on the app
  itself, App Review is not required." (App Review page.)
- Business Verification: "If your app will only be used by app users who have a role
  on the app itself you do not need to complete verification." (Business Verification
  page.)
- For Instagram Login, Standard Access covers "Instagram professional accounts you
  own or manage and have added to your app in the App Dashboard". (Business Login
  page.) The Instagram account is added under App Roles and "must be public". (Create
  an Instagram app.)
- So the owner's own accounts, and every self-hoster who makes their own app, should
  need **no App Review and no Business Verification**. Each self-hoster makes their own
  Meta app, just as each makes their own X app.
- **Conflict to test first:** the same "Create an Instagram app" page also says
  "Instagram requires successful completion of the App Review process before your app
  can access live data." And the app modes page says data made in Development mode,
  "such as test posts, can only be seen by role users". That page describes Consumer
  apps; Business apps have no modes, so it should not apply, but this must be proven:
  a post must be visible to a signed-out browser before Meta work goes further.
- A developer can hold a role on at most 15 apps not linked to a verified business.
  (Create an Instagram app.)

### Tokens and refresh

- Facebook Login: short-lived user token (about 1 to 2 hours), exchanged server-side
  at `GET /oauth/access_token?grant_type=fb_exchange_token` for a long-lived one of
  "about 60 days". `GET /{user-id}/accounts` then gives each Page's token, which does
  not expire unless the owner changes password, loses the Page role or removes the
  app. Meta warns: "Do not depend on these lifetimes remaining the same." (Access
  tokens; Get Long-Lived Tokens.)
- Instagram Login: one-hour token, exchanged at `graph.instagram.com/access_token`
  (`ig_exchange_token`) for 60 days. Refresh at `refresh_access_token`
  (`ig_refresh_token`) when the token is "at least 24 hours old but has not expired";
  the new token lasts 60 days. A daily cron refresh is enough. (Access token and
  Refresh access token references.)
- Better Auth: it has a Facebook provider, but the Page token comes from a second call
  after sign-in, and Facebook Login for Business uses a configuration ID rather than
  plain scopes. Whether Better Auth's provider can pass that is unverified. The
  simplest fit may be a small hand-written OAuth flow that stores the Page token
  encrypted in `connections`, like the Bluesky and Mastodon secrets. Decide during the
  build, after reading Better Auth's Facebook provider docs.

### Facebook Page posting

- Text: `POST /{page-id}/feed` with `message` and optional `link`. "Either `link` or
  `message` must be supplied." (Page Feed reference.) Text-only posts are fine.
- One image: `POST /{page-id}/photos` as `multipart/form-data`, or with a public
  `url`. Alt text: `alt_text_custom`, "Accessible alternative description for an
  image." Files: JPEG, BMP, PNG, GIF, TIFF; "Files can not exceed 10MB"; PNG best under
  1 MB. (Page Photos reference.) Multipart works, so Facebook does not need the
  public media URL. WebP is not in the list.
- Several images: upload each with `published=false`, then `POST /{page-id}/feed`
  with `attached_media[n]={"media_fbid": ...}` and `message`. Unpublished photos are
  deleted after about 24 hours. (Page Photos reference.)
- Facebook can schedule posts itself (`scheduled_publish_time`), but Postarella should
  not use it: Postarella schedules, and a native schedule would break cancel and
  retry.
- Response: `{id, post_id}`. Post URL: `https://www.facebook.com/{post_id}` is the
  usual form; VERIFY, or read `permalink_url` from the post.

### Instagram content publishing

- Flow: `POST /{ig-user-id}/media` with `image_url`, `caption` and `alt_text`; check
  `GET /{container-id}?fields=status_code` until `FINISHED`; then
  `POST /{ig-user-id}/media_publish` with `creation_id`. Meta suggests checking "once
  per minute, for no more than 5 minutes". Containers expire after 24 hours. (Content
  Publishing; IG User Media reference.)
- Alt text: `alt_text`, added "March 24, 2025", up to 1000 characters, images only.
- Carousels: up to 20 items, each made with `is_carousel_item=true`, then a
  `CAROUSEL` container. All items are cropped to the first image's aspect ratio.
- **Text-only posts are not possible.** Every post is an image or video container.
  `limits.ts` must refuse an Instagram slice with no image.
- Images: "JPEG only", at most 8 MB, aspect ratio "within a 4:5 to 1.91:1 range",
  width 320 to 1440 (scaled), sRGB. Caption up to 2200 characters, 30 hashtags, 20
  mentions. (IG User Media reference.) Postarella accepts PNG, GIF and WebP and does
  not convert (M4 out of scope), so Instagram slices with non-JPEG images must be
  refused at schedule time. Checking the aspect ratio needs the image size, which
  means reading the JPEG header; small, but new code.
- Links in captions are not clickable on Instagram (widely known; not stated in the
  pages read).
- Daily limit: the prose says "100 API-published posts within a 24-hour moving
  period"; the carousel section and the `content_publishing_limit` reference say 50
  ("currently `50`"). Postarella should read
  `GET /{ig-user-id}/content_publishing_limit` (fields `quota_usage`, `config`)
  instead of hard-coding either. 400 containers per 24 hours. (Content Publishing;
  content_publishing_limit reference.)

### How Instagram fetches media, and a signed URL proposal

Meta says: "We will cURL your image using the passed in URL so it must be on a public
server", and URLs should be plain US-ASCII. No rules on redirects or content type are
documented. Instagram Login has no image upload endpoint; `rupload.facebook.com`
resumable upload is video only and only for Facebook Login apps. (Content Publishing;
IG User Media reference.)

Postarella's media route (`routes/api/media/[id].ts`) serves files to the signed-in
owner only. Proposal:

- A new route, for example `GET /media-link/{id}?exp={unix}&sig={hex}`, that serves
  one image with no sign-in when `sig` is a valid HMAC-SHA256 of `{id}.{exp}` and
  `exp` is in the future.
- The key is a new Worker secret (`MEDIA_LINK_KEY`, made with the newsecret skill),
  not `CREDENTIALS_KEY`, so each key has one job.
- The dispatcher makes a link that lasts 15 minutes just before creating the
  container. Meta fetches during container creation and processing, which the docs
  bound at about 5 minutes.
- The route serves `image/jpeg` with `nosniff` and `Cache-Control: no-store`,
  compares signatures in constant time, and returns 404 (not 403) on any failure.
- Only image IDs that belong to a pending or sending Instagram delivery get links.
- Tradeoff: for 15 minutes, anyone with the link can read that one image. The image is
  about to be public on Instagram, so this leaks nothing new.

### Rate limits and costs

- Platform limits: an app may make "200 * Number of Users" calls per rolling hour.
  Page token calls use the Business Use Case limit, "4800 * Number of Engaged Users"
  per 24 hours; Instagram uses "4800 * Number of Impressions". When both could apply,
  the Business Use Case limit wins. A one-owner app is far below these. (Rate
  Limiting page.)
- Cost: none of the pages read mention any fee for the Graph API, Instagram Platform,
  App Review or Business Verification. Treated as free; not confirmed by an explicit
  statement.

### Subrequest budget per post

- Facebook: 1 request for text or one image, 1 + N for N images.
- Instagram: 1 container, 1 to 3 status checks, 1 publish, 1 permalink read: about 5
  for one image; about 4 + N for a carousel of N. All fit the dispatcher's 40-request
  budget.

## YouTube

### Community posts (Operator wants them)

**Not available to Postarella today.** The Data API has a `posts` resource since 16
November 2026 ("Added support for the `posts` resource, which represents a YouTube
post"). But: "During the pilot phase, the resource and its methods are available only
to select launch partners (approved Google Cloud projects), with broader public API
access planned for General Availability in 2027." (Revision history; posts
reference.)

What it will look like, from the pilot reference: `POST
https://youtube.googleapis.com/youtube/v3/posts` "Creates and publishes a text-only
post or an image post" (images via `posts.imageUpload`); scopes `youtube`,
`youtubepartner` or `youtube.force-ssl` (not `youtube.upload`); 1 unit from a separate
"Post Uploads" quota; "Posts created with this method are public and are published
immediately; scheduled posts aren't supported", which suits Postarella. (posts and
posts.insert reference.) No application form for the pilot is published. Recommended:
wait for general availability, then add community posts as a small follow-up to the
YouTube milestone, asking for `youtube.force-ssl` at connect time only then.

### Video uploads

- Quota: `videos.insert` "uses the dedicated Video Uploads quota bucket (1 unit per
  call, with default limits of 100 uploads per day and 100 per minute per project)".
  Other calls share a separate 10,000 units a day. (videos.insert reference; Quota
  calculator; Getting started.) SPEC section 11's "about 1,600 units, about 6 a day"
  is out of date.
- Privacy lock: "Videos uploaded through the videos.insert method from unverified API
  projects are no longer restricted to private viewing mode", reversing the July 2020
  policy (revision history, 2 November 2026). The audit guide now says "you don't need
  an audit to upload public or unlisted videos within your default quota". An audit
  (form at support.google.com/youtube/contact/yt_api_form) is only for more quota.
  SPEC section 11 and roadmap M5 are out of date on this.
- Default privacy: if `status.privacyStatus` is left out it is `public`, and "Certain
  uploads might default to private based on creator account settings". Postarella
  should always send `privacyStatus` (default `private`, per SPEC).
- Size: up to 256 GiB; types `video/*` or `application/octet-stream`. (videos.insert.)
- Resumable protocol: start with `POST .../upload/youtube/v3/videos?uploadType=resumable&part=...`
  and `X-Upload-Content-Length`; the `Location` header is the session URL. `PUT` the
  bytes; `201` means done. On a broken upload, `PUT` with `Content-Range: bytes */TOTAL`
  returns `308` and a `Range` header of what arrived; continue from there. Chunks must
  be multiples of 256 KB, and the guide says chunking is "rarely necessary and is
  actually discouraged". (Resumable upload guide.)
- Thumbnails (`thumbnails.set`): 50 units, up to 50 MiB. Optional.
- Terms: section 9.1 of the YouTube API Services Terms requires specific warning text
  next to any upload button. The YouTube milestone must add it.

### Uploading from a Worker

- Subrequests: free plan, 50 external and 1,000 to Cloudflare services (R2) per
  invocation; paid plan 10,000 by default. (Workers limits.)
- Cron wall time: up to 15 minutes per run; CPU 10 ms on the free plan, but waiting on
  network does not count. (Workers limits.)
- Simplest plan: one streamed `PUT` of the whole file, body taken straight from the R2
  object with a fixed `Content-Length`. That is one external subrequest and almost no
  CPU, because the bytes never pass through JavaScript. If it breaks, the next run asks
  for the stored range and sends the rest. This follows Google's advice against
  chunking. VERIFY in the build that workerd accepts an R2 body as a fixed-length
  request body (it should, via `FixedLengthStream` if needed).
- Fallback: 8 MiB chunks read with R2 range reads, as SPEC section 11 describes. A
  100 MB file is 13 external subrequests.
- Getting the video into R2: a request to the Worker is capped at 100 MB on a free
  Cloudflare zone (Workers limits). Bigger videos need an R2 multipart upload in parts
  under 100 MB (each part at least 5 MiB), or a presigned upload straight to R2. Check
  what Void's storage API offers before choosing.
- An upload of several hundred MB may not finish in one 15-minute cron run. The
  delivery then needs a "still uploading" state that keeps the session URL, which
  SPEC section 9 does not have. Propose: keep the session URL in the delivery row and
  let the next run resume it, with the stuck-`sending` timeout raised for YouTube.

### Consent screen and verification

- An OAuth app in Testing with an external user type "is issued a refresh token
  expiring in 7 days". (Google OAuth 2.0 page.) So the consent screen must be in
  Production.
- Refresh tokens unused for six months stop working; at most 100 refresh tokens per
  account per client ID. (Same page.)
- Whether `youtube.upload` is a "sensitive" scope, and the exact limits for an
  unverified app in Production (user cap, warning screen), were not confirmed in the
  pages read. Check the scope's label in Google Cloud Console during the build. For a
  single owner, the unverified-app warning is a one-time click.

## Steam

There is no supported API to post Steam announcements or events.

- The Web API index has no method that creates or publishes news or events. `ISteamNews`
  has only `GetNewsForApp` and `GetNewsForAppAuthed`, both read only. (Steamworks Web
  API; ISteamNews.)
- Publisher Web API keys cover Microtransactions, Sales Data, Economy and General API
  calls; none covers announcements. (Web API authentication.)
- The Events and Announcements tools are manual, in the community hub admin panel.
  Steam makes an outbound RSS feed per game ("which you can use to post announcements
  to your own site, social media, or elsewhere"); there is no inbound feed import.
  (Event tools page.)

Verdict: keep Steam parked. The only automation would be driving the partner website
with a signed-in browser, which is unsupported and against the spirit of Postarella.

## Threads (chained posts)

### Per network

| Network       | How to chain                                                                                                                                                                                                                                         | What the next post needs from the last                                                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bluesky       | `reply: { root, parent }`, each a strong ref (`uri` + `cid`) (`app.bsky.feed.post` lexicon, `replyRef`)                                                                                                                                              | The root's and the parent's `uri` and `cid`. `createRecord` returns both. Postarella stores the URI today; it must also keep the CID.                   |
| Mastodon      | `in_reply_to_id` on `POST /api/v1/statuses` (Statuses page)                                                                                                                                                                                          | The parent's status ID (already stored as `remote_id`).                                                                                                 |
| X             | `reply: { in_reply_to_tweet_id }` on `POST /2/tweets` (Create Post page)                                                                                                                                                                             | The parent's post ID. **But see the restriction below.**                                                                                                |
| Discord       | Webhooks have no `message_reference` (replies). Consecutive messages in the same channel read as a thread. In a forum or media channel, the first message can open a thread (`thread_name`) and later ones go into it (`thread_id`). (Webhook page.) | Nothing for a plain channel; the thread ID for a forum.                                                                                                 |
| Facebook Page | A comment on the post: `POST /{object-id}/comments` with `message` (and optionally an image). Needs `pages_manage_engagement` or the `MODERATE` task. (Comments reference.)                                                                          | The post ID. The docs say "Publish new comments to any object" and do not mention commenting on your own post; test it.                                 |
| Instagram     | A comment on the media: `POST /{ig-media-id}/comments` with `message`. Needs `instagram_business_manage_comments` (Instagram Login) or `instagram_manage_comments` (Facebook Login). (IG Media Comments reference.)                                  | The media ID. Links in Instagram comments are not documented as clickable (in practice they are not), so "link in the first comment" does little there. |
| YouTube       | Not applicable to video uploads. A pinned comment is possible via the API but out of scope.                                                                                                                                                          |                                                                                                                                                         |

### X: replies are restricted, and the price is unclear

- X changelog, 23 February 2026: "Programmatic replies via `POST /2/tweets` are now only
  permitted when the original Post's author has "summoned" the replier (by @mentioning
  that account or quoting one of its Posts)." Self-serve tiers only. The entry does not
  say whether replying to your own post counts. The linked forum post could not be read
  (403). **This must be tested before building threads for X.** If self-replies are
  refused, X threads cannot be built on the pay-per-use tier.
- Price (Pricing page): "Post: Create" $0.015, "Post: Create (with URL)" $0.200, "Post:
  Create (summoned)" $0.010. Changelog, 16 April 2026: "Posts containing a URL are $0.20
  per Post (summoned replies remain $0.01)." The docs do not say whether a summoned
  reply that contains a URL costs $0.01 or $0.20, nor whether a self-reply is
  "summoned". So moving the link into a reply may save money, may cost the same, or
  may not be allowed at all. The reason it is common practice is reach: X is widely
  reported to show posts with links to fewer people. Measure on one test thread with
  X's usage numbers before promising savings in the README.
- **Result, 2026-12-07 (M6):** X accepts a reply to your own post through the API on
  the pay-per-use tier. A two-part self-reply without links cost about $0.03. A
  two-part thread with the URL in part 2 cost about $0.215 on X, so the reply with a
  URL was billed at the $0.20 URL price, not the $0.01 summoned price. Moving the link
  into a reply does not save money on X; it may still help reach. Details and links in
  DECISIONS (2026-12-07).

### How a thread fits the slice model

Today a post (wheel) has one delivery (slice) per network. Proposal:

- A post gets ordered **parts** (part 1 is the current body; parts 2 and up are
  replies). Each part can have its own text and images. `schedule_post` takes a list.
- One delivery per network per part, with a `part` number. All parts of one network
  share the post's scheduled time.
- **Ordering:** the dispatcher may claim part k+1 for a network only when part k for
  that network is `sent`. It reads the parent's remote IDs from part k's row (and the
  root's from part 1 for Bluesky). It can send several parts in one run if the request
  budget allows; otherwise the next run continues.
- **Partial failure:** if part k fails, later parts of that network stay `pending` and
  are shown as "waiting for part k". Other networks carry on.
- **Retry:** `retry_failed` on part k sets only that delivery back to `pending`; once it
  is sent, the chain continues. Nothing already sent is sent again, which keeps SPEC
  section 9's "never duplicate" rule.
- **Cancel:** canceling part k cancels the later parts on that network too (a reply to
  nothing makes no sense).
- **Limits:** `limits.ts` checks every part. A network that cannot chain (X, if
  self-replies are refused) is refused for multi-part posts at schedule time, with a
  clear message, rather than sending only part 1.
- The stuck-`sending` rule is unchanged.

## Proposed roadmap

Accepted by the Operator on 2026-12-07, with the choices recorded in
`docs/DECISIONS.md`; `docs/roadmap/v1.md` now lists these milestones as planned.

Order follows the Operator's choice, with threads placed before Meta so the Meta
adapters are built with replies in mind. YouTube's existing M5 becomes M8, and open
source readiness becomes M9. All are **proposed** until the Operator accepts them.

### M5 (proposed): Discord

- Scope: webhook connection form (encrypted), Discord adapter (text, up to 4 images
  with alt text, `allowed_mentions` empty, `wait=true`), `limits.ts` rules, health
  check (`GET` the webhook, which is free and has no side effects), 404 marks the
  connection broken. Optional bot token for crossposting is out of scope unless the
  Operator asks.
- Definition of done: one post with an image and alt text reaches Discord, Bluesky and
  Mastodon from one `schedule_post` call, and `get_post` shows the Discord message
  link.
- Operator sets up: a Discord server and channel, a webhook (Server Settings,
  Integrations, Webhooks), and pastes the URL.

### M6 (proposed): Threads

- Scope: parts in the data model and `schedule_post`, ordered dispatch, partial
  failure and retry per part, Compose and post detail pages show parts. Bluesky,
  Mastodon and Discord first. X only if a self-reply test passes.
- First step: one manual self-reply on X through the API from the Operator's test
  account, recording the result and the cost charged. Stop and report if refused.
- Definition of done: a two-part thread (part 1 without a link, part 2 with one)
  reaches Bluesky, Mastodon and Discord in order; forcing part 2 to fail on one network
  and retrying it sends only that part; X is either in the same test or is refused at
  schedule time with a clear message.
- Operator sets up: nothing new; one X test post (about $0.02 to $0.22).

### M7 (proposed): Meta (Facebook Page and Instagram)

- First step (stop and report if it fails): with a Business-type app and only the
  owner's roles, post one test photo to the Page and to Instagram, and check both are
  visible to a signed-out browser. This settles the App Review conflict.
- Scope: Facebook Login for Business connect flow storing a long-lived Page token
  (Instagram Login as fallback if the Operator wants it), Facebook adapter (text,
  multipart photos with `alt_text_custom`), Instagram adapter (containers, status
  polling, publish, `alt_text`, carousels), signed media links (`MEDIA_LINK_KEY`),
  `limits.ts` rules (Instagram needs an image, JPEG only, 8 MB, aspect ratio,
  `content_publishing_limit` check), threads as comments if M6 is done.
- Definition of done: one post with a JPEG image and alt text reaches the Facebook Page
  and Instagram; both are visible signed out; a text-only post to Instagram is refused
  at schedule time.
- Operator sets up: a Meta developer account, a Business-type app with Facebook Login
  for Business and the Instagram product, a Facebook Page, an Instagram professional
  account (business or creator, public) linked to that Page, the app's client ID and
  secret.

### M8 (proposed, was M5): YouTube

- Scope as in the current M5, updated: no audit needed for public uploads, quota shown
  as uploads left of 100 a day, streamed upload from R2 with resume, a "still
  uploading" state, the Terms 9.1 upload warning, a way to get large videos into R2.
  `docs/youtube.md` explains the Production consent screen and the 7-day Testing
  token. Community posts wait for general availability (2027).
- Definition of done: a scheduled video appears publicly on the Operator's channel
  with the title and description given; an upload cut off mid-way resumes on the next
  run.
- Operator sets up: a Google Cloud project with the YouTube Data API v3 enabled, an
  OAuth client (web), consent screen set to Production, a YouTube channel.

### M9 (proposed, was M6): Open source readiness

- Unchanged, plus per-network setup guides for Discord, Meta and YouTube.

### Parked

- Steam: no supported API.
- YouTube community posts: pilot only until 2027.
- Discord crossposting with a bot token: on request.

## Open questions for the Operator

1. Accept the order Discord, Threads, Meta, YouTube, open source readiness, and the
   renumbering? Should `0.1.0` still be tagged at the end of open source readiness,
   now that it comes later?
2. Discord: webhook URL only, or also an optional bot token for announcement
   crossposting?
3. Discord images: cap at 8 MiB each to keep memory low, or test lazy multipart first?
4. Meta: build Facebook Login for Business (needs the Instagram account linked to a
   Page) first, Instagram Login (no Page, 60-day token with daily refresh) first, or
   both?
5. Instagram takes JPEG only. Refuse other formats (simple), or bring image conversion
   forward from v2?
6. Threads on X: if self-replies are refused on the pay-per-use tier, drop X from
   threads, or post X as a single post with all parts joined?
7. YouTube: the largest video size to support? Under 100 MB keeps the upload path
   simple; larger needs R2 multipart.
8. YouTube community posts: wait for general availability, or does the Operator want
   to contact Google about the pilot themselves?

## Spec corrections (for SPEC section 11 when the milestones are built)

- YouTube: unverified projects are no longer locked to private (2 November 2026).
- YouTube: an upload costs 1 unit from a separate bucket of 100 uploads a day, not
  about 1,600 of 10,000.
- YouTube: Google discourages chunking; one streamed upload with resume is preferred.
- X: programmatic replies are restricted since 23 February 2026; a "summoned" reply
  costs $0.010.
- SPEC section 10's `network` union and `Adapter` will need `discord`, `facebook` and
  `instagram`.

## Upstream candidates

For the Operator to report by hand if wanted. Nothing was posted.

- **Meta docs:** the Instagram content publishing page gives two daily limits (100 in
  the rate limit section, 50 in the carousel section and the
  `content_publishing_limit` reference).
- **Meta docs:** "Create an Instagram app" says App Review is needed to access live
  data, while the App Review and Business Verification pages say neither is needed for
  apps used only by people with roles.
- **Meta docs:** the Pages "posts" guide and "getting started" guide list different
  permissions for posting.
- **X docs:** the 23 February 2026 reply restriction does not say whether replying to
  your own post counts as "summoned", and the pricing page does not say what a
  summoned reply with a URL costs.
- **Discord docs:** the 25 MiB request size is documented for Create Message only, not
  for Execute Webhook; the message link format is not documented.
- **YouTube docs:** the posts pilot names no way to apply.

## Sources

Discord (docs.discord.com, redirected from discord.com/developers):

- Webhook resource: https://docs.discord.com/developers/resources/webhook
- Message resource (crosspost, attachments, request size): https://docs.discord.com/developers/resources/message
- Channel resource (announcement channels, followers): https://docs.discord.com/developers/resources/channel
- Reference, uploading files: https://docs.discord.com/developers/reference
- Rate limits: https://docs.discord.com/developers/topics/rate-limits
- OAuth2 (`webhook.incoming`): https://docs.discord.com/developers/topics/oauth2
- Permissions: https://docs.discord.com/developers/topics/permissions

Meta (Graph API v27.0):

- Pages posts guide: https://developers.facebook.com/docs/pages-api/posts
- Pages getting started: https://developers.facebook.com/docs/pages-api/getting-started
- Page photos: https://developers.facebook.com/docs/graph-api/reference/page/photos/
- Page feed: https://developers.facebook.com/docs/graph-api/reference/page/feed/
- Comments: https://developers.facebook.com/docs/graph-api/reference/object/comments/
- Access tokens: https://developers.facebook.com/docs/facebook-login/guides/access-tokens
- Long-lived tokens: https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived
- Instagram Platform overview: https://developers.facebook.com/docs/instagram-platform/overview
- Instagram Login: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login
- Business Login for Instagram: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login
- Content publishing: https://developers.facebook.com/docs/instagram-platform/content-publishing
- IG User media: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media
- content_publishing_limit: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit
- IG Media comments: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-media/comments
- Comment moderation: https://developers.facebook.com/docs/instagram-platform/comment-moderation
- Instagram access token: https://developers.facebook.com/docs/instagram-platform/reference/access_token
- Instagram refresh token: https://developers.facebook.com/docs/instagram-platform/reference/refresh_access_token
- Create an Instagram app: https://developers.facebook.com/docs/instagram-platform/create-an-instagram-app
- App modes: https://developers.facebook.com/docs/development/build-and-test/app-modes
- App types: https://developers.facebook.com/docs/development/create-an-app/app-dashboard/app-types
- App roles: https://developers.facebook.com/documentation/development/build-and-test/app-roles
- Access levels: https://developers.facebook.com/docs/graph-api/overview/access-levels
- App Review: https://developers.facebook.com/docs/app-review
- Business Verification: https://developers.facebook.com/docs/development/release/business-verification
- Rate limiting: https://developers.facebook.com/docs/graph-api/overview/rate-limiting

YouTube and Google:

- API resources: https://developers.google.com/youtube/v3/docs
- Revision history: https://developers.google.com/youtube/v3/revision_history
- posts (pilot): https://developers.google.com/youtube/data/reference/rest/v3/posts
- posts.insert (pilot): https://developers.google.com/youtube/data/reference/rest/v3/posts/insert
- videos.insert: https://developers.google.com/youtube/v3/docs/videos/insert
- Resumable uploads: https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol
- Quota calculator: https://developers.google.com/youtube/v3/determine_quota_cost
- Getting started (quota): https://developers.google.com/youtube/v3/getting-started#quota
- Quota and compliance audits: https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits
- Audit form: https://support.google.com/youtube/contact/yt_api_form
- thumbnails.set: https://developers.google.com/youtube/v3/docs/thumbnails/set
- API Services Terms: https://developers.google.com/youtube/terms/api-services-terms-of-service
- OAuth 2.0 (refresh token expiry): https://developers.google.com/identity/protocols/oauth2#expiration
- OAuth app verification: https://support.google.com/cloud/answer/13463073

Steam:

- Web API overview: https://partner.steamgames.com/doc/webapi_overview
- Web API index: https://partner.steamgames.com/doc/webapi
- ISteamNews: https://partner.steamgames.com/doc/webapi/ISteamNews
- Web API authentication: https://partner.steamgames.com/doc/webapi_overview/auth
- Events and Announcements: https://partner.steamgames.com/doc/marketing/event_tools

Threads (current networks):

- Bluesky `app.bsky.feed.post` lexicon (`replyRef`): https://github.com/bluesky-social/bsky/blob/main/lexicons/app/bsky/feed/post.json
  (the `app.bsky` lexicons moved there from the atproto repository; docs.bsky.app
  returned an empty page on 2026-12-07)
- `com.atproto.repo.strongRef`: https://github.com/bluesky-social/atproto/blob/main/lexicons/com/atproto/repo/strongRef.json
- Mastodon statuses: https://docs.joinmastodon.org/methods/statuses/
- X create post: https://docs.x.com/x-api/posts/create-post
- X pricing: https://docs.x.com/x-api/getting-started/pricing
- X changelog (23 February and 16 April 2026): https://docs.x.com/changelog

Cloudflare:

- Workers limits (subrequests, request body, CPU, wall time): https://developers.cloudflare.com/workers/platform/limits/
- Subrequest limit change, 2026-02-11: https://developers.cloudflare.com/changelog/post/2026-02-11-subrequests-limit/
- R2 uploads (multipart parts at least 5 MiB): https://developers.cloudflare.com/r2/objects/upload-objects/
