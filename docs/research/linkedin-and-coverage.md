# LinkedIn, link-post coverage, and announcing blog posts

Written 2026-12-16. This is research, not a build. Nothing was posted, no account or
app was registered, and nothing was deployed.

The question, as narrowed by the Operator during the research: the Operator publishes a
blog post on their own website. The blog platform stays separate; Postarella will not
host or publish blogs. When a post goes live, the blog side tells Postarella, and
Postarella publishes a short social post that **links to the article** on every
connected network. This report answers three things:

1. Can Postarella post to LinkedIn, as a personal profile and as a company Page?
2. Which other networks are worth adding for link posts, and at what cost?
3. How should a blog platform tell Postarella that a post is live?

It does not repeat what Postarella already has or plans (SPEC sections 7, 10 and 11;
roadmap M5 to M9; `docs/research/r2-next-networks.md`; the Meta and YouTube setup
guides). Facts were read in official docs on 2026-12-16 unless marked otherwise. Each
fact has its source next to it or in the numbered list at the end. **[unverified]**
marks something that could not be confirmed in an official source. Terms of service
and legal points are listed as items to confirm, not conclusions.

## Summary

- **LinkedIn personal profile: possible, self-serve, with two catches.** The "Share on
  LinkedIn" product grants `w_member_social` [L1]. But a token lasts 60 days and
  programmatic refresh tokens are only for "approved Marketing Developer Platform
  (MDP) partners" [L6][L7], so the owner must reconnect about every 60 days. And
  LinkedIn's API Terms list "Use the Content or the APIs to automate posting on the
  LinkedIn Services" among the restrictions [L12]. That line needs a reading by the
  Operator before any build.
- **LinkedIn company Page: not realistic for most self-hosters.** It needs the
  Community Management API, which is "only available to registered legal organizations
  for commercial use cases only", with a verified business email, legal name, address,
  website, privacy policy, and a Page super admin who verifies the app [L9]. The app
  must be a new one with no other API products [L10]. A rejected app cannot apply again
  [L9]. No review time is published. Postarella could support it for those who pass,
  but the setup guide cannot promise approval.
- **LinkedIn does not build link previews through the API.** "The Posts API does not
  support URL scraping for article post creation"; the caller must send the title,
  description and thumbnail [L3]. Bluesky is the same, and Postarella's Bluesky adapter
  does not build link cards today (it only adds link facets). So a "link post" needs a
  small new piece: read the article's Open Graph tags once, and give every adapter the
  title, description and image.
- **Best next networks for link posts:** Threads (link previews, 250 posts a day, no
  App Review for the owner, reuses the M7 Meta work) and Telegram channels (a bot
  token, automatic link previews, no review). Pixelfed, Lemmy and Tumblr are small
  but niche. Reddit, Pinterest, TikTok and Google Business Profile are gated by review,
  and TikTok's guidelines rule out a personal posting tool outright. Medium and
  Substack have no supported posting API.
- **Trigger design:** treat the blog's **feed** (RSS, Atom or JSON Feed) as the one
  source of truth, and let any webhook be only a "poke" that says "look now". A cron
  poll catches anything a poke missed. This works for every blog platform with a
  feed, needs one parser, and makes duplicates easy to stop: one row per feed item id.
  Announcements default to a short hold (a pending post with a cancel window) or a
  draft that waits for approval, chosen per feed.

## Contents

1. LinkedIn
2. Coverage for link posts
3. Announcing a blog post: the trigger side
4. Recommended order of work
5. Full-article cross-posting (far future)
6. Decisions for the Operator
7. Sources

---

## 1. LinkedIn

### 1.1 Two ways to post

```mermaid
flowchart LR
    subgraph Personal["Personal profile"]
        P1["Developer app<br/>+ Share on LinkedIn<br/>+ Sign In with LinkedIn (OpenID)"]
        P2["Scopes: openid profile w_member_social"]
        P3["Author: urn:li:person:{id}"]
        P1 --> P2 --> P3
    end
    subgraph Page["Company Page"]
        C1["New developer app<br/>+ Community Management API only"]
        C2["Vetting: legal organization,<br/>business email, Page super admin verifies"]
        C3["Development tier<br/>500 calls/app/day, 12 months"]
        C4["Standard tier<br/>screencast + test account"]
        C5["Scope: w_organization_social<br/>Author: urn:li:organization:{id}"]
        C1 --> C2 --> C3 --> C4
        C3 --> C5
    end
```

|                      | Personal profile                                                                                                                               | Company Page                                                                                                                                                                                                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product              | Share on LinkedIn, which "will grant you `w_member_social`" [L1]                                                                               | Community Management API [L8]                                                                                                                                                                                                                                                                     |
| Scopes               | `w_member_social`; `openid profile` to learn the member id [L1][L2]                                                                            | `w_organization_social` (post), `r_organization_social` (read) [L8]                                                                                                                                                                                                                               |
| Who can post         | The signed-in member                                                                                                                           | A member with the Page role ADMINISTRATOR, DIRECT_SPONSORED_CONTENT_POSTER or CONTENT_ADMIN [L3]                                                                                                                                                                                                  |
| Review               | None stated on the product page [L1]. In practice it is added from the Products tab at once **[unverified: no official statement either way]** | Vetting before Development tier: verified business email ("Personal email addresses won't pass"), legal name, registered address, website, privacy policy, and a Page super admin must verify the app [L9]. "Only available to registered legal organizations for commercial use cases only" [L9] |
| Review time          | Not applicable                                                                                                                                 | Not stated [L9]                                                                                                                                                                                                                                                                                   |
| Limits while waiting | None beyond the daily limits below                                                                                                             | Development tier: "500 API calls for an app for 24 hrs" and "100 API calls per member" ; integration must be finished "within twelve months" [L8]                                                                                                                                                 |
| Moving up            | Not applicable                                                                                                                                 | Standard tier needs a screencast, test credentials and a privacy policy [L9]                                                                                                                                                                                                                      |
| Other rules          |                                                                                                                                                | Request Development tier only "with new developer applications that don't have access to other API products" [L10]. A rejected app "won't be able to re-apply" [L9]                                                                                                                               |

The member id: the Share page says to use Sign In with LinkedIn (OpenID Connect) to get
the person URN [L1]; `GET https://api.linkedin.com/v2/userinfo` returns `sub`, the "User
identifier" [L2]. The docs do not say outright that `sub` is the id that goes into
`urn:li:person:{id}` [L2][L4]. **[unverified: test with a real call]**

Whether every developer app must be linked to a LinkedIn Page, even for personal
posting, is not stated in the pages read. The quick start says to "Create a LinkedIn
Page" first [L11]. **[unverified for Share on LinkedIn]**

### 1.2 Which endpoint

- The Share on LinkedIn page documents the older `POST /v2/ugcPosts` [L1].
- The Posts API (`POST https://api.linkedin.com/rest/posts`) "replaces the ugcPosts
  API" and lists `w_member_social` among its permissions [L3]. The schema allows a
  person or organization as `author` [L4]. No sunset date for `ugcPosts` is published
  [L13].
- Every `/rest` call needs `Linkedin-Version: YYYYMM` and
  `X-Restli-Protocol-Version: 2.0.0` [L3][L5]. A version is "supported and stable for
  a minimum of one year before sunset" [L5]. The latest is 202611; 202601 sunsets on
  15 January 2027 [L13].

Recommendation: use `/rest/posts` for both personal and Page posts, with one version
constant in the adapter. **This adds a yearly chore**: bump the version before it
sunsets, or LinkedIn posts stop. Add it to the release checklist and show the version's
sunset date on the Connections card. Whether a Share-on-LinkedIn-only app may call
`/rest/posts` is not stated [L3]; **test it first**, and fall back to `ugcPosts` if
refused.

### 1.3 What a post can carry

| Content                                 | Rule                                                                                                                                                                  | Source    |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Text (`commentary`)                     | Required. No number is published; `FIELD_LENGTH_TOO_LONG` is the error. Widely reported as 3,000 characters **[unverified]**                                          | [L4]      |
| Mentions, hashtags                      | "little text" format; "All reserved characters need to be escaped with a backslash" even outside mentions                                                             | [L14]     |
| Link ("article")                        | `content.article` with `source`, `title`, `description`, `thumbnail` (an image URN). "The Posts API does not support URL scraping"; the caller must send these fields | [L3]      |
| One image                               | Upload with `POST /rest/images?action=initializeUpload`, then send the bytes to `uploadUrl`. JPG, GIF, PNG, under 36,152,320 pixels. File size not stated             | [L15]     |
| Several images                          | MultiImage post, "minimum of 2 images and maximum of 20"                                                                                                              | [L16]     |
| Alt text                                | `altText`, "Maximum length is 4,086 characters, recommended ... less than 120"                                                                                        | [L4][L15] |
| Video                                   | MP4, 3 seconds to 30 minutes, 75 KB to 500 MB (the schema says 5 GB; conflict), uploaded in 4 MB parts with ETags, then `finalizeUpload`                              | [L17]     |
| Native LinkedIn articles or newsletters | Not available through any page read. The "article" content type is a link to an outside page                                                                          | [L3]      |

The `escape` rule matters: any `(`, `)`, `[`, `]`, `{`, `}`, `@`, `#`, `*`, `_`, `~`,
`<`, `>`, `|` or `\` in an announcement must be escaped, or LinkedIn reads it as markup
**[the exact reserved list: read it from L14 during the build]**.

Link reach: it is widely reported that LinkedIn shows posts with outside links to fewer
people. LinkedIn does not document this. **[unverified]** Postarella should not try to
work around it (for example "link in first comment"); the Operator decides per post.

### 1.4 Limits and tokens

- Share on LinkedIn: 150 requests per member per day, 100,000 per app per day (UTC)
  [L1]. Other limits are "not published" and show in the Developer Portal [L18]. An
  announcement costs about 3 calls (image upload start, upload, post), so the limit
  is not a concern.
- Access tokens: "issued with a 60-day lifespan" [L6].
- Refresh tokens (one year) exist only for "approved Marketing Developer Platform
  (MDP) partners" [L7]; "available for a limited set of partners" [L6]. A Share-only
  app gets none **[the docs do not say so in one sentence; inferred from L6 and L7]**.
  When the token expires, the owner reconnects; if they are still signed in to
  LinkedIn, the consent screen may be skipped [L6].
- LinkedIn "reserves the right to revoke Refresh Tokens or Access Tokens at any time"
  [L7].

So the LinkedIn connection needs an "expires in N days" badge on Connections and a
clear "reconnect LinkedIn" failure, the same pattern as X's refused refresh token.

### 1.5 Terms: items to confirm

These are quotes from the API Terms of Use, "Last revised on December 13th, 2022" [L12].
They are for the Operator to read, not a legal opinion.

1. Section 3.1, item 26, a restriction: "Use the Content or the APIs to automate
   posting on the LinkedIn Services." Scheduling your own post is a common feature of
   LinkedIn's marketing partners, but the text does not carve it out. **Confirm before
   building.**
2. Section 3.1, item 20: no "creating multiple Applications for identical, or largely
   similar, usage". Each self-hoster registering their own app for the same open
   source tool may or may not count. **Confirm.**
3. Section 2.2: "do not require your Users to obtain their own Access Credentials to
   use your Application." In Postarella the user and the developer are the same
   person, but the guide would tell every self-hoster to make their own app. **Confirm.**
4. Section 4.1 and 4.2: no storing Content except as allowed; "You may store the
   Application-specific Member tokens". Postarella stores tokens and the ids of its own
   posts only.
5. The Community Management API is a vetted program with extra Marketing API Terms
   [L12]. Not read in this research.

### 1.6 What a self-hoster would set up (compared with Meta and YouTube)

| Step          | Meta (M7 guide)                        | YouTube (M8 guide)                        | LinkedIn personal                                | LinkedIn Page                                                                           |
| ------------- | -------------------------------------- | ----------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Account       | Facebook Page, professional Instagram  | YouTube channel                           | Their own LinkedIn profile                       | A LinkedIn Page they administer                                                         |
| Developer app | Business-type Meta app                 | Google Cloud project                      | LinkedIn developer app (possibly tied to a Page) | A **new** app with only Community Management API                                        |
| Products      | Facebook Login for Business, Instagram | YouTube Data API v3                       | Share on LinkedIn, Sign In with LinkedIn         | Community Management API                                                                |
| Review        | None for role users                    | None for own use                          | None stated                                      | Vetting, then Standard tier with screencast                                             |
| Who qualifies | Anyone                                 | Anyone                                    | Anyone                                           | Registered legal organizations only                                                     |
| Secrets       | App ID, secret (and Instagram ones)    | Client ID, secret                         | Client ID, secret                                | Client ID, secret                                                                       |
| Token care    | Page token does not expire             | Refresh token (Production consent screen) | **Reconnect every 60 days**                      | Refresh token only if approved as a Marketing partner **[unverified for this program]** |
| Yearly chore  | Graph API version                      | None                                      | `Linkedin-Version` bump                          | Same                                                                                    |

A `docs/guides/linkedin-setup.md` would follow the same shape as the Meta guide: create
the app, add the two products, add the redirect URL (absolute, `https`, no `#`, must
match exactly [L6]), put the client ID and secret in Infisical, and one manual test
post before code.

### 1.7 Fit with Postarella

- Connect flow: Better Auth has a LinkedIn social provider **[unverified: check its
  docs for custom scopes]**. As with Meta, a small hand-written OAuth flow storing the
  token encrypted in `connections` may be simpler, since Postarella needs the token
  for posting, not for sign-in.
- Adapter: text, one image or a MultiImage post, alt text, and the article card for
  link posts. Threads (SPEC M6) would need comments, which need other permissions; set
  `canReply: false` at first.
- `limits.ts`: 3,000 characters **[unverified]**, escaping applied by the adapter,
  20 images.

---

## 2. Coverage for link posts

### 2.1 How each network shows a link

The announcement is "short text plus a link to the article". What matters is whether
the network shows a preview card, who builds it, and what it costs.

| Network                 | Card built by                                                                                   | What Postarella must send                                                                                                                                                         | Source       |
| ----------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Bluesky (built)         | **Postarella**. "each client fetches and embeds this card metadata, including blob upload"      | `app.bsky.embed.external` with `uri`, `title`, `description`, optional `thumb` blob up to 1,000,000 bytes. **Postarella does not do this today**; links are clickable facets only | [B1][B2]     |
| Mastodon (built)        | The server, from Open Graph tags ("Preview card ... generated using OpenGraph tags")            | Nothing; the URL in the text is enough. The `fediverse:creator` meta tag on the blog can show the author's fediverse account under the card, once the author verifies the domain  | [M1][M2][M3] |
| X (built)               | X, from Twitter Card meta tags **[unverified: the cards page returned 402]**                    | The URL in the text. **A post with a URL costs $0.20 instead of $0.015** (DECISIONS 2026-12-07, M6)                                                                               | [X1]         |
| Discord (built)         | Discord: "builds that card automatically by fetching the page and reading the metadata"         | The URL in the text. Title 70 bytes, description 350 bytes, 5 links per message                                                                                                   | [D1]         |
| Facebook Page (M7)      | Facebook scrapes the URL; `name`, `description`, `picture` can override                         | `link` on `POST /{page-id}/feed`                                                                                                                                                  | [F1][F2]     |
| Instagram (M7)          | No cards; links in captions are not clickable **[unverified in official docs; widely known]**   | An image is required; the link goes in the profile or the caption as plain text                                                                                                   | r2 report    |
| YouTube (M8)            | Not a fit: video uploads only; community posts wait for 2027                                    | n/a                                                                                                                                                                               | r2 report    |
| LinkedIn                | **Postarella** (no scraping)                                                                    | `content.article` with title, description, thumbnail image URN                                                                                                                    | [L3]         |
| Threads                 | Threads, from the first URL in the text, or the `link_attachment` parameter on a text post      | The URL, max 5 links per post                                                                                                                                                     | [T1]         |
| Telegram channel        | Telegram, unless turned off; `link_preview_options` can pick the URL and size                   | The URL in the text                                                                                                                                                               | [G1]         |
| Tumblr                  | Tumblr fetches Open Graph data if a link block has only `url`                                   | A `link` block in NPF; links may be redirected through Tumblr                                                                                                                     | [U1]         |
| Pixelfed                | Not stated; image posts are the norm                                                            | An image; text up to 500 characters (one config read said 2,000)                                                                                                                  | [P1]         |
| Lemmy                   | **[unverified]** The server is widely reported to fetch the title and thumbnail for a link post | `name`, `url`, `body` on create post **[unverified]**                                                                                                                             | —            |
| Nostr                   | No card in the event; each client renders links its own way                                     | Kind 1 note with the URL in `content`                                                                                                                                             | [N1]         |
| Pinterest               | A Pin is an image with a destination `link`                                                     | Image plus `link` **[field list unverified]**                                                                                                                                     | [I1]         |
| Reddit                  | Reddit builds the preview for a link submission **[unverified]**                                | Link submission to a subreddit **[unverified: docs unreachable]**                                                                                                                 | —            |
| Google Business Profile | A post with a `LEARN_MORE` call to action and a URL                                             | `callToAction`                                                                                                                                                                    | [Q1]         |

**Consequence for Postarella:** most networks build the card themselves, but Bluesky
and LinkedIn do not, and those are two of the networks the Operator will use most. So
link posts need the article's title, description and image **once**, at intake time,
and each adapter decides whether to use them. Section 3.6 proposes the shape.

### 2.2 The coverage table

Effort is in sessions of the size used so far (one milestone of moderate size, about
one session). "Self-host fit" asks whether an ordinary person running their own copy
can set it up without a company or a business review.

| Destination                                                 | Supported posting API                                                                   | Auth and approval cost                                                                                                                                                                                | Link post                            | Text length                      | Self-host fit                                                                                            | Rough effort                             |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| LinkedIn personal                                           | Yes, Posts API [L3]                                                                     | Own app, self-serve; reconnect every 60 days; Terms item 26 to confirm                                                                                                                                | Card sent by Postarella              | ~3,000 **[unverified]**          | Good, if the Terms allow it                                                                              | 1.5 (OAuth, adapter, image upload, card) |
| LinkedIn Page                                               | Yes [L8]                                                                                | Vetting for registered organizations; new single-product app; no published wait                                                                                                                       | Same                                 | Same                             | Poor for individuals; fine for a company                                                                 | +0.5 on top of personal, after approval  |
| Threads                                                     | Yes [T1]                                                                                | Meta app with the Threads use case; testers need no App Review; 60-day token, refresh after 24 hours                                                                                                  | Server-built card                    | 500                              | Good; same Meta account work as M7                                                                       | 1 (reuses M7 signed media links)         |
| Telegram channel                                            | Yes, Bot API [G1]                                                                       | Bot token from BotFather; the bot is added to the channel as an admin **[admin rule unverified]**                                                                                                     | Server-built card                    | 4,096; 1,024 for a photo caption | Very good; no review                                                                                     | 0.5                                      |
| Pixelfed                                                    | Yes, Mastodon-style API [P1]                                                            | Token on the owner's instance                                                                                                                                                                         | Plain link; image needed in practice | 500 (or instance setting)        | Good, small audience                                                                                     | 0.5 (shares code with Mastodon)          |
| Lemmy                                                       | Yes **[docs not readable; details unverified]**                                         | Username and password to a JWT on the owner's instance                                                                                                                                                | Native link posts to a community     | Title plus body                  | Good, but posting your own blog to communities is often unwelcome; the Operator would pick one community | 1                                        |
| Tumblr                                                      | Yes, NPF [U1]                                                                           | OAuth 2 app registration; approval not stated; 250 posts per day per user                                                                                                                             | Link block, server fetches metadata  | Long                             | Good                                                                                                     | 1                                        |
| Nostr                                                       | Yes, open protocol [N1]                                                                 | A private key (or a remote signer, NIP-46 [N3]); relays chosen by the owner; no approval                                                                                                              | Plain URL in a kind 1 note           | No fixed limit                   | Good, but needs a signing library (new dependency) and key custody                                       | 1.5                                      |
| Pinterest                                                   | Yes, API v5                                                                             | Business account; Trial pins are "only visible to their creator as Sandbox entities"; Standard needs a video demo of the OAuth flow; forum reports of weeks-long waits **[anecdotal]**                | Image Pin with a link                | Title and description            | Poor: each self-hoster must pass review                                                                  | 1, plus review                           |
| Reddit                                                      | Yes, Data API **[unverified]**                                                          | Since late 2025, new apps reportedly need explicit approval under the Responsible Builder Policy **[official pages unreachable; third-party reports]**                                                | Native link submission               | Title 300 **[unverified]**       | Poor; and subreddit rules on self-promotion                                                              | 1, plus approval                         |
| Google Business Profile                                     | Yes, `localPosts` v4 [Q2]                                                               | Profile "verified and active for 60+ days", an access request form, approval shown as quota changing from 0 to 300 QPM [Q3]                                                                           | `LEARN_MORE` button                  | 1,500 **[unverified]**           | Only for local businesses                                                                                | 1, plus approval                         |
| TikTok                                                      | Yes, but not for this use                                                               | Unaudited posts are private; the guidelines say "Not acceptable: A utility tool to help upload contents to the account(s) you or your team manages", and forbid a `client_secret` in open source [K1] | Video or photo only; no link posts   | n/a                              | **No**                                                                                                   | Do not build                             |
| Medium                                                      | No. "The Medium API is no longer supported"; "We don't allow any new integrations" [W1] | n/a                                                                                                                                                                                                   | n/a                                  | n/a                              | No                                                                                                       | Do not build                             |
| Substack                                                    | No official posting API found **[searched; none found]**                                | n/a                                                                                                                                                                                                   | n/a                                  | n/a                              | No                                                                                                       | Do not build                             |
| Instagram, Facebook, YouTube, Discord, X, Bluesky, Mastodon | Covered by existing or planned milestones                                               |                                                                                                                                                                                                       |                                      |                                  |                                                                                                          | Link-card work only (section 3.6)        |

### 2.3 Notes on single networks

- **Threads.** Posting is allowed "on behalf of Threads testers on your app" before
  advanced access; testers grant permissions "at any time" [T1][T2]. Limits: 250
  published posts per rolling 24 hours; a quota endpoint reports it [T1][T3]. Text
  posts are allowed; images need a public URL, the same need M7 solves with signed
  media links [T2]. Tokens: 60 days, refreshable once at least 24 hours old [T4]. Note
  that permission grants "last 90 days for public profiles" [T4] **[meaning for a
  long-running connection unclear; test]**. Whether the Threads use case can live in
  the same Meta app as M7 is not stated [T5].
- **Telegram.** Bot API version 10.5 (22 November 2026). Rate guidance: "avoid sending
  more than one message per second" in a chat, about 30 messages per second overall
  [G2]. One announcement is one `sendMessage` or `sendPhoto` call. A good fit for a
  "blog updates" channel.
- **X.** Already built. A link announcement always pays the $0.20 URL price. Moving
  the link to a reply does not save money (DECISIONS 2026-12-07, M6). The README
  warning should mention blog announcements by name.
- **Instagram.** A poor fit for link announcements: an image is required and the link
  is not clickable. Leave Instagram off the default list for blog announcements.

---

## 3. Announcing a blog post: the trigger side

### 3.1 What Postarella offers today

- **MCP** at `/mcp`, OAuth 2.1 through Better Auth's `mcp()` plugin with Dynamic Client
  Registration (SPEC 7.2). `schedule_post` already does what an announcement needs.
  But a CI job or a blog server is not an MCP client and cannot do an interactive
  OAuth sign-in.
- **The dashboard**, for the signed-in owner.
- **No REST API and no API keys.** `routes/` has only `mcp.ts`, the media route, an
  internal dispatch route and the `.well-known` pass-through. SPEC 7.2 mentions a
  static bearer token only as a fallback for MCP, not built.
- The v2 parking lot already lists "Webhook intake: when the CMS publishes, create a
  wheel automatically" (roadmap v2, V2-C).

So a blog trigger needs a new, non-interactive way in.

### 3.2 What blog platforms can send

| Platform                                     | Built-in "on publish" signal                                                                                                                                              | Signing                                                                                                      | Source     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| Ghost                                        | Webhooks for `post.published`, `post.published.edited`, `post.unpublished`, `post.scheduled`; any 2xx is success                                                          | A `secret` field exists when creating a webhook; how Ghost signs with it is **not stated** in the pages read | [H1][H2]   |
| WordPress.com                                | Webhooks with a `publish_post` action, which "Runs when a post is published, or if it is edited and its status is 'published'". Admins only; not for plugin-enabled sites | Not stated                                                                                                   | [H3]       |
| WordPress (self-hosted)                      | No outbound webhook in core. A small plugin can use `transition_post_status` and `wp_remote_post`                                                                         | Whatever the plugin does                                                                                     | [H4][H5]   |
| WordPress (any)                              | Update Services: an XML-RPC ping to a list of URLs "each time you create or update a post"                                                                                | None                                                                                                         | [H6]       |
| Static sites (Hugo, Astro, Eleventy, Jekyll) | None: publishing is a deploy. Hugo makes RSS by default; Astro via `@astrojs/rss`                                                                                         | n/a                                                                                                          | [H7][H8]   |
| GitHub Actions                               | A workflow step after deploy can `curl` with a secret from `secrets.*`                                                                                                    | Whatever Postarella asks for                                                                                 | [H9][H10]  |
| Netlify                                      | Outgoing webhook on "Deploy succeeded"                                                                                                                                    | JWS in `X-Webhook-Signature` if a secret is set                                                              | [H11]      |
| Cloudflare Pages                             | Notification "Deployment success" to a generic webhook                                                                                                                    | The secret is sent as-is in `cf-webhook-auth`                                                                | [H12][H13] |
| Vercel                                       | `deployment.succeeded`, `deployment.promoted` (Pro and Enterprise)                                                                                                        | `x-vercel-signature`                                                                                         | [H14]      |

Two lessons:

1. Every platform has a feed, but they do not agree on webhooks, payloads or signing.
2. Deploy hooks (Netlify, Cloudflare Pages, Vercel, a CI step) say "the site changed",
   not "this post is new". Only the feed knows which posts are new.

### 3.3 Options

| Option                              | How                                                                                                                                | For                                                                                                                                      | Against                                                                                       |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A. MCP `schedule_post`              | The owner asks Claude "announce my new post"                                                                                       | Exists today; the owner sees the text                                                                                                    | Manual; not automatic                                                                         |
| B. Signed content webhook           | Blog sends `{url, title, summary, image}` with an HMAC signature (Standard Webhooks [H15])                                         | Exact, instant                                                                                                                           | Every platform needs its own glue; Ghost and WordPress.com signing differ or are undocumented |
| C. Feed poll                        | Cron reads the feed, announces new items                                                                                           | Works with every blog, no glue on the blog side                                                                                          | Delay up to the poll interval; needs an XML parser                                            |
| **D. Feed plus poke (recommended)** | Feed is the source of truth. Any webhook is only a "poke" that makes Postarella read the feed now. Cron reads it every hour anyway | One parser, one de-duplication rule; any platform's webhook works without per-platform payload code; a missed poke is caught by the poll | Still needs the XML parser; the post must be in the feed when the poke arrives                |

Why the poke can be simple: it carries no content and only makes Postarella fetch a
feed URL the owner configured. A forged poke can at worst cause one extra fetch. So it
can be authenticated with a long random token in the URL or in a header (which also
fits Cloudflare's `cf-webhook-auth` and a GitHub Actions secret), rate limited, without
per-platform signature code. Signed content webhooks (option B) can come later if a
platform has no feed.

### 3.4 Recommended design

```mermaid
sequenceDiagram
    autonumber
    participant Blog as Blog platform<br/>(Ghost, WordPress, CI)
    participant Hook as Postarella<br/>POST /hooks/feed/{token}
    participant Svc as services/announcements
    participant Feed as Blog feed (RSS/Atom/JSON)
    participant DB as D1
    participant Cron as crons/dispatch
    participant Net as Networks

    Blog->>Hook: poke (post published / deploy succeeded)
    Hook->>Hook: check token, rate limit
    Hook->>Svc: checkFeed(source)
    Note over Cron,Svc: the hourly cron also calls checkFeed
    Svc->>Feed: GET with If-None-Match / If-Modified-Since
    Feed-->>Svc: 200 feed (or 304, stop)
    Svc->>DB: INSERT feed_items(source, item_id) ON CONFLICT DO NOTHING
    alt item is new
        Svc->>Feed: GET article page, read Open Graph tags
        Svc->>DB: store link card (title, description, image in R2)
        Svc->>DB: create post (text from template) and deliveries
        Note over Svc,DB: mode "hold": pending at now + delay<br/>mode "draft": waits for approval
    else item already seen
        Svc-->>Hook: nothing to do
    end
    Hook-->>Blog: 202 Accepted
    Cron->>DB: claim due deliveries
    Cron->>Net: publish with link card
```

Parts:

- **Feed sources.** A new table, for example `feed_sources(id, url, token_hash,
  mode, delay_minutes, template, networks, etag, last_modified, checked_at)`. The
  Connections page (or a new "Blog" page) adds a source. One source is enough for
  most owners.
- **Poke route.** `POST /hooks/feed/{token}` (also accept the token in a header).
  Compare a hash of the token in constant time; return `202` and do the work in
  `waitUntil`, so slow feeds do not time out the caller. Return `404` for a bad
  token. The token is created and shown once, like a password.
- **Poll.** The existing cron calls `checkFeed` for each source at most once an hour,
  with conditional GET (ETag, `If-Modified-Since`). The poll is the safety net.
- **Fetching.** Feed and article fetches are fetches of owner-chosen URLs. Use the
  same rules the R1 report set for `upload_media` (https only, size cap, timeout,
  content type check; Cloudflare refuses private addresses in production).
- **Parsing.** Workers have no `DOMParser`. Reading RSS and Atom needs either a small
  XML parser dependency or a hand-written reader for the few fields needed (id or
  guid, link, title, summary, published date). JSON Feed needs nothing. **This is a
  new dependency decision** (AGENTS.md: ask first). Hand-written is possible, but XML
  edge cases (CDATA, entities, namespaces) are a known trap.

### 3.5 Duplicates, templates, approval

**No double announcements.**

- Key each item by `(source_id, item_key)`, where `item_key` is the Atom `id` (which
  must be "a permanent, universally unique identifier" [H16]), else the RSS `guid`,
  else the normalized link URL. RSS `guid` is a permalink by default [H17].
- Insert the key first, with a unique index, and create the post only when the
  insert added a row. Two pokes at once, or a poke and the cron together, then
  produce one announcement. This is the same "one conditional write decides" rule as
  SPEC section 9, with no locks.
- **First run:** when a source is added, mark every item already in the feed as seen.
  Otherwise the whole archive is announced at once. Show "N existing posts skipped".
- **Edits:** a changed title or a Ghost `post.published.edited` poke does not
  announce again, because the key is the same. A post whose URL changes may look new
  if the feed has no stable id; prefer the id, and document it.
- **Old items:** ignore items with a published date older than, say, 7 days, as a
  second guard (for example after a feed migration changes every id).

**Message template.**

- One template per source, for example `New post: {title}\n\n{summary}\n\n{url}`,
  with placeholders `{title}`, `{summary}`, `{url}`, `{tags}` (as hashtags).
- An optional override per network, because limits differ (X 280 weighted, Threads
  500, Bluesky 300 graphemes, LinkedIn longer). If the filled template is too long,
  `{summary}` is shortened at a word boundary and marked with an ellipsis; `{title}`
  and `{url}` are never cut. This is a small, visible exception to SPEC's "never
  truncates silently": the shortening only applies to the summary placeholder, and the
  draft or held post shows the final text before it goes out. **Flag for the Operator.**
- Per post override: a feed item can carry its own text in a field the owner adds
  (for example a front matter field rendered into the feed as a custom element).
  Optional and later.

**When it goes out.**

| Mode                       | What happens                                                                                                                     | Fits                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Hold (recommended default) | The post is created as pending with `scheduled_at = now + delay` (default 15 minutes). The owner can edit or cancel on the Board | SPEC 12: no `publish_now`, a window to cancel |
| Draft                      | The post is created with a new status `draft` and is not sent until the owner approves it on the Board or with an MCP tool       | First weeks of use; careful owners            |
| Immediate                  | Delay 0                                                                                                                          | Not recommended; same as `publish_now`        |

Draft needs one new state in SPEC section 9 (`draft --> pending: approve`,
`draft --> canceled: discard`) and an `approve_post` action in the service layer (and
the MCP tool list). Hold needs no state change.

Nothing notifies the owner when a draft is waiting; Postarella has no notification
channel. The Board shows it. A Discord or Telegram "note to self" could come later.

### 3.6 Link cards in the adapter interface

Add an optional link to the job, filled at intake (and from Compose for manual posts):

```ts
// server/adapters/types.ts (proposal)
export interface PublishLink {
  url: string;
  title: string;
  description: string;
  image?: PublishMedia; // the article's og:image, stored in R2
}
export interface PublishJob {
  // ...existing fields
  link?: PublishLink;
}
```

- Bluesky: `app.bsky.embed.external`; the image must be at most 1,000,000 bytes
  [B2]. Bluesky allows one embed per post, so a post with both images and a link
  keeps the images and drops the card (the link stays clickable).
- LinkedIn: `content.article` with the image uploaded first [L3][L15].
- Facebook: `link` parameter; Facebook scrapes [F1].
- Mastodon, X, Discord, Threads, Telegram: nothing extra; the URL in the text is
  enough.
- Images larger than 1 MB for Bluesky need resizing, which is v2 (Cloudflare Images,
  V2-B). Until then, skip the thumbnail when it is too big and say so on the post
  detail page.

### 3.7 Effort

| Piece                                                                                                               | Effort            |
| ------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `link` in posts and jobs, Open Graph reader, link cards for Bluesky (and Facebook in M7)                            | 1 session         |
| Feed sources table, poke route, cron poll, parser, de-duplication, first-run skip                                   | 1 to 1.5 sessions |
| Templates with per-network overrides, hold mode                                                                     | 0.5 session       |
| Draft state, approve action, Board buttons, MCP tool                                                                | 0.5 to 1 session  |
| Guide: Ghost webhook, WordPress (plugin snippet or Update Services), GitHub Actions step, Netlify, Cloudflare Pages | 0.5 session       |

About 3.5 to 4.5 sessions in total, as one milestone ("Blog announcements") plus the
guide.

---

## 4. Recommended order of work

```mermaid
flowchart LR
    A["Link cards<br/>(PublishLink, Bluesky card)"] --> B["Blog announcements<br/>(feed + poke, hold, templates)"]
    B --> C["M7 Meta<br/>(Facebook link param)"]
    C --> D["Threads<br/>(reuses M7)"]
    B --> E["Telegram channel"]
    B --> F["LinkedIn personal<br/>(after Terms check)"]
    F --> G["LinkedIn Page<br/>(only if vetted)"]
    D --> H["Later: Pixelfed, Tumblr,<br/>Lemmy, Nostr"]
```

| Order  | Work                                                                     | Why here                                                                              | Effort             |
| ------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------ |
| 1      | Link cards in the job, Bluesky card                                      | Bluesky is already a main network and shows no card today                             | 1                  |
| 2      | Blog announcements (feed, poke, de-dup, templates, hold; draft optional) | The Operator's actual goal; works with the networks that exist                        | 2.5 to 3.5         |
| 3      | M7 Meta as planned, with the `link` parameter for Facebook               | Already planned; small addition                                                       | as planned         |
| 4      | Telegram channel                                                         | Cheapest new network; no review                                                       | 0.5                |
| 5      | Threads                                                                  | Good link previews; reuses M7 app and signed media links                              | 1                  |
| 6      | LinkedIn personal                                                        | High value for blog posts, but blocked on the Terms question and the 60-day reconnect | 1.5                |
| 7      | LinkedIn Page                                                            | Only for owners who pass vetting; the Operator would test it first                    | 0.5 after approval |
| 8      | M8 YouTube as planned                                                    | Not a link network; order relative to the above is the Operator's call                | as planned         |
| Later  | Pixelfed, Tumblr, Lemmy, Nostr                                           | Small audiences or new dependencies                                                   | 0.5 to 1.5 each    |
| No     | TikTok, Medium, Substack                                                 | No allowed path                                                                       | —                  |
| Parked | Pinterest, Reddit, Google Business Profile                               | Each self-hoster must pass a review                                                   | —                  |

This changes the planned order (M7 Meta, then M8 YouTube). Items 1 and 2 could also
come after M7 and M8; the report recommends them first because they are what the
Operator asked for and they improve every existing network.

---

## 5. Full-article cross-posting (far future)

Publishing the whole article on other platforms (Medium, DEV, Hashnode, Ghost,
WordPress) is out of scope: the blog stays the only home of the article, and SPEC
section 3 already rules out CMS posting. If it is ever wanted, the copies would need a
canonical link back to the original (DEV's `canonical_url` exists for this [W2]), and
Medium and Substack have no supported API to do it [W1].

---

## 6. Decisions for the Operator

1. **Blog announcements before or after M7 and M8?**
   Recommendation: before. Link cards and blog announcements make every existing
   network useful for the stated goal, and they are small.
2. **Trigger design: feed plus poke, signed content webhook, or both?**
   Recommendation: feed plus poke only. One parser and one de-duplication rule; add a
   signed content webhook later only for a platform without a feed.
3. **XML parsing: add a small XML parser dependency, or hand-write a reader for RSS
   and Atom?** (New dependency; AGENTS.md asks for approval.)
   Recommendation: a small, widely used, dependency-free parser with a compatible
   license, picked and checked at the start of the milestone. Hand-written XML is the
   kind of clever code the style guide warns against. Support JSON Feed too, since it
   costs nothing.
4. **Default mode for a new feed: hold or draft?**
   Recommendation: draft for the first source until the owner trusts the template,
   then hold with a 15-minute delay. Build hold first; draft if the Operator wants it.
5. **Summary shortening: allow the `{summary}` placeholder to be shortened to fit a
   network's limit?** This bends SPEC's "never truncates silently".
   Recommendation: allow it for `{summary}` only, shown in the held or draft post, and
   never for the title, URL or hand-written text.
6. **LinkedIn Terms, item 26 ("automate posting"), item 20 (several apps for the same
   use) and section 2.2 (users' own credentials):** does the Operator accept the risk
   after reading them?
   Recommendation: read them, and if still unsure, ask LinkedIn developer support
   before building. Do not build LinkedIn until this is settled.
7. **LinkedIn: personal profile only, or Page too?**
   Recommendation: personal first. Try Page vetting for the Operator's organization
   only if it is a registered legal organization; ship Page support only after a real
   approval.
8. **LinkedIn 60-day reconnect: acceptable?**
   Recommendation: yes, with an expiry badge and a reminder on the Board 7 days before.
9. **Which new networks, and in what order?**
   Recommendation: Telegram, Threads, LinkedIn personal. Park Pinterest, Reddit and
   Google Business Profile; do not build TikTok, Medium or Substack.
10. **Instagram in blog announcements?**
    Recommendation: off by default for feed sources (image required, links not
    clickable).
11. **Link plus images on Bluesky (one embed only):** keep images or keep the card?
    Recommendation: keep the images when the owner added some; otherwise the card.

---

## 7. Sources

LinkedIn (Microsoft Learn; page dates are the "updated" dates shown):

- [L1] Share on LinkedIn (2023-12-14): https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/share-on-linkedin
- [L2] Sign In with LinkedIn using OpenID Connect (2024-08-08): https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2
- [L3] Posts API (2026-05-13): https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- [L4] Post API schema (2026-04-30): https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/post-api-schema
- [L5] Versioning (2026-11-16): https://learn.microsoft.com/en-us/linkedin/marketing/versioning
- [L6] Authorization code flow (2026-05-15): https://learn.microsoft.com/en-us/linkedin/shared/authentication/authorization-code-flow
- [L7] Programmatic refresh tokens (2025-10-08): https://learn.microsoft.com/en-us/linkedin/shared/authentication/programmatic-refresh-tokens
- [L8] Increasing access, tiers and permissions (2026-10-19): https://learn.microsoft.com/en-us/linkedin/marketing/increasing-access
- [L9] Community Management app review (2026-02-11): https://learn.microsoft.com/en-us/linkedin/marketing/community-management-app-review
- [L10] Community Management overview and FAQ (2026-05-15): https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview
- [L11] Marketing quick start (2026-08-17): https://learn.microsoft.com/en-us/linkedin/marketing/quick-start
- [L12] API Terms of Use (last revised 13 December 2022): https://www.linkedin.com/legal/l/api-terms-of-use
- [L13] Marketing migrations and version sunsets (2026-11-16): https://learn.microsoft.com/en-us/linkedin/marketing/integrations/migrations
- [L14] Little text format (2025-10-16): https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/little-text-format
- [L15] Images API (2026-06-24): https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/images-api
- [L16] MultiImage API (2026-04-30): https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/multiimage-post-api
- [L17] Videos API (2026-03-02): https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/videos-api
- [L18] Rate limits (2025-08-20): https://learn.microsoft.com/en-us/linkedin/shared/api-guide/concepts/rate-limits
- Restricted use cases (2025-08-29), read, nothing on automated posting: https://learn.microsoft.com/en-us/linkedin/marketing/restricted-use-cases

Link handling on existing and planned networks:

- [B1] Bluesky docs, website card embeds: https://github.com/bluesky-social/bsky-docs/blob/main/docs/advanced-guides/posts.md (docs.bsky.app returned an empty page)
- [B2] `app.bsky.embed.external` lexicon: https://github.com/bluesky-social/bsky/blob/main/lexicons/app/bsky/embed/external.json
- [M1] Mastodon PreviewCard (last updated 2026-10-08): https://docs.joinmastodon.org/entities/PreviewCard/
- [M2] Mastodon Status entity (last updated 2026-05-22): https://docs.joinmastodon.org/entities/Status/
- [M3] Mastodon blog, author attribution (2 July 2024): https://blog.joinmastodon.org/2024/07/highlighting-journalism-on-mastodon/
- [X1] X create post: https://docs.x.com/x-api/posts/create-post (the cards overview at developer.x.com returned 402)
- [D1] Discord link previews: https://docs.discord.com/developers/link-previews/overview
- [F1] Facebook Page feed: https://developers.facebook.com/docs/graph-api/reference/page/feed/
- [F2] Facebook sharing for webmasters: https://developers.facebook.com/docs/sharing/webmasters/

Other networks:

- [T1] Threads posts: https://developers.facebook.com/docs/threads/posts
- [T2] Threads get started: https://developers.facebook.com/docs/threads/get-started
- [T3] Threads troubleshooting, rate limiting: https://developers.facebook.com/docs/threads/troubleshooting#rate-limiting
- [T4] Threads long-lived tokens: https://developers.facebook.com/documentation/threads/get-started/long-lived-tokens
- [T5] Threads use case: https://developers.facebook.com/documentation/development/create-an-app/threads-use-case
- [G1] Telegram Bot API (Bot API 10.5, 22 November 2026): https://core.telegram.org/bots/api
- [G2] Telegram bots FAQ: https://core.telegram.org/bots/faq
- [U1] Tumblr NPF: https://www.tumblr.com/docs/npf ; API v2 and rate limits: https://www.tumblr.com/docs/en/api/v2
- [P1] Pixelfed statuses API: https://developers.pixelfed.org/api/statuses
- [N1] Nostr NIP-01: https://github.com/nostr-protocol/nips/blob/master/01.md
- [N2] Nostr NIP-23 (long-form): https://github.com/nostr-protocol/nips/blob/master/23.md
- [N3] Nostr NIP-46 (remote signing): https://github.com/nostr-protocol/nips/blob/master/46.md
- [I1] Pinterest access tiers: https://developers.pinterest.com/docs/key-concepts/access-tiers/ ; connect an app: https://developers.pinterest.com/docs/getting-started/connect-app/ (the pin create reference did not load)
- Pinterest review waits (anecdotal, forum): https://community.pinterest.biz/t/update-developer-app-approvals/45527
- Reddit (official pages refused or 403; third-party reports only, unverified): https://molehill.io/blog/reddit_killed_self-service_api_keys_your_options_for_automated_reddit_integration , https://www.redditapis.com/blogs/reddit-data-api-2026 . Official pages to read by hand: https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy and https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki
- [Q1] Google Business Profile posts: https://developers.google.com/my-business/content/posts-data
- [Q2] localPosts.create: https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts/create
- [Q3] Business Profile API prerequisites: https://developers.google.com/my-business/content/prereqs
- [K1] TikTok content sharing guidelines (last updated 30 November 2026): https://developers.tiktok.com/doc/content-sharing-guidelines ; get started: https://developers.tiktok.com/doc/content-posting-api-get-started ; tokens: https://developers.tiktok.com/doc/oauth-user-access-token-management
- [W1] Medium API (archived 2 March 2023): https://github.com/Medium/medium-api-docs
- [W2] DEV (Forem) API, create article: https://developers.forem.com/api/v1

Trigger side:

- [H1] Ghost webhooks: https://docs.ghost.org/webhooks
- [H2] Ghost Admin API, creating a webhook: https://docs.ghost.org/admin-api/webhooks/creating-a-webhook
- [H3] WordPress.com webhooks (reviewed 11 August 2026): https://wordpress.com/support/webhooks/
- [H4] WordPress `transition_post_status`: https://developer.wordpress.org/reference/hooks/transition_post_status/
- [H5] WordPress `wp_remote_post`: https://developer.wordpress.org/reference/functions/wp_remote_post/
- [H6] WordPress Update Services: https://developer.wordpress.org/advanced-administration/wordpress/update-services/
- [H7] Hugo RSS templates (last updated 8 November 2026): https://gohugo.io/templates/rss/
- [H8] Astro RSS: https://docs.astro.build/en/guides/rss/
- [H9] GitHub Actions events: https://docs.github.com/en/actions/writing-workflows/choosing-when-your-workflow-runs/events-that-trigger-workflows
- [H10] GitHub Actions secrets: https://docs.github.com/en/actions/security-for-github-actions/security-guides/using-secrets-in-github-actions
- [H11] Netlify deploy notifications (last updated 15 December 2026): https://docs.netlify.com/site-deploys/deploy-notifications/
- [H12] Cloudflare notifications available: https://developers.cloudflare.com/notifications/notification-available/
- [H13] Cloudflare webhook destinations: https://developers.cloudflare.com/notifications/get-started/configure-webhooks/
- [H14] Vercel webhooks API: https://vercel.com/docs/webhooks/webhooks-api
- [H15] Standard Webhooks spec 1.0.0: https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md
- [H16] Atom, RFC 4287 section 4.2.6: https://www.rfc-editor.org/rfc/rfc4287#section-4.2.6
- [H17] RSS 2.0 `guid`: https://www.rssboard.org/rss-specification
- WebSub (W3C Recommendation), considered and not recommended because few blogs run a hub: https://www.w3.org/TR/websub/
- POSSE (IndieWeb), the practice this design follows: https://indieweb.org/POSSE

### Pages that could not be read

Reddit (all official pages), the Pinterest pin create reference, the X cards overview
(402), Lemmy's API reference (404), docs.bsky.app (empty page), Hashnode (redirect not
followed), Substack (no API page found), and Medium's import help page (403). Claims
that depend on them are marked **[unverified]**.
