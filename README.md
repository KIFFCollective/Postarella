# Postarella

> One post, every network.

Postarella is a small cross-posting router that you run on your own Cloudflare account.
You write a post once, and it goes to Bluesky, Mastodon, Discord and X, now or at a time you
choose. An AI client such as Claude schedules posts through an MCP server, and a small
dashboard handles setup and shows what is queued. It is free software under
AGPL-3.0-or-later, and one deployment has one owner.

![The Board: a list of upcoming posts, showing the time, network, text and status of each](docs/images/board.png)

_See what goes out next, and where._

![Compose: a post about a Saturday market, with one of three pictures ticked to go with it](docs/images/compose.png)

_Write once and pick your pictures. Further down, you choose the networks and the time._

![The Images page in dark mode: three stored pictures, each with its alt text](docs/images/cellar.png)

_Keep pictures with their descriptions, in light or dark. All accounts and posts shown are made up._

The maintainer's own deploy is at https://postarella.kiff.website. Visitors who are not signed in see a
landing page there; the owner sees the Board.

**Status:** early, but it posts. Version `0.1.0` is the first release; what is in it is in
[`CHANGELOG.md`](CHANGELOG.md).

- **In 0.1.0:** Bluesky, Mastodon, Discord and X (X is optional and costs money). Text,
  images with alt text, scheduling, and threads on all four.
- **Not in 0.1.0:** Facebook Page and Instagram (roadmap M7), YouTube (M8), video, and a
  hosted demo. You run your own copy.

Claude schedules posts through seven MCP tools (`schedule_post`, `list_queue`,
`get_post`, `cancel_post`, `retry_failed`, `upload_media`, `list_connections`). The
dashboard has a Board, Compose, Images, Connections and a
page per post.

## Quick start

You need a Cloudflare account with R2 enabled, Node.js 24.22+ or 26.12+, pnpm and git. The details of each
step are under "Deploy" below.

```sh
git clone https://github.com/KIFFCollective/Postarella.git && cd Postarella
pnpm install
# First make void.config.ts and void.lock.json your own ("Deploy", step 1).
pnpm exec void connect --platform cloudflare   # sign in to Cloudflare
pnpm exec void secret put CREDENTIALS_KEY      # paste a random 64 character hex key
pnpm exec void deploy --platform cloudflare
```

Then open the URL it prints, create the owner account straight away, and add `<your URL>/mcp`
to Claude as a custom connector.

## Deploy

About 10 minutes. You need:

- A [Cloudflare account](https://dash.cloudflare.com/sign-up) with R2 enabled (open
  **R2** in the dashboard once; Cloudflare may ask for a payment method even for the
  free allowance).
- Node.js 24.22+ or 26.12+ (an LTS release; Void refuses Node 25), pnpm
  (`npm install -g pnpm@latest`) and git.

```sh
git clone https://github.com/KIFFCollective/Postarella.git
cd Postarella
pnpm install
```

**1. Make the configuration your own.** The repository holds the maintainer's deployment:

- Delete `void.lock.json`. It records their account and resources.
- In `void.config.ts`, remove the `cloudflare.account_id` line, or set it to your own
  account ID.
- In `void.config.ts`, `cloudflare.routes` names their hostname, which your account cannot
  use. Set it to `routes: []` to use your workers.dev address, or put a hostname from a zone
  in your own account there.

**Then sign in to Cloudflare.** This opens your browser.

```sh
pnpm exec void connect --platform cloudflare
```

**2. Set the encryption key.** It encrypts the network credentials you type into the
dashboard. Make one, save it in your password manager, then paste it at the prompt.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
pnpm exec void secret put CREDENTIALS_KEY
```

Keep this key. If you replace it, every stored credential becomes unreadable and you have
to connect each network again.

**3. Deploy.** This builds, creates the D1 database and R2 bucket, applies the database
migrations and publishes the Worker.

Preview URLs are off, so
set `CLOUDFLARE_WORKERS_SUBDOMAIN` in your shell to your account's workers.dev
subdomain (the dashboard shows it under **Workers & Pages**), which the deploy uses to
check the new version:

```sh
export CLOUDFLARE_WORKERS_SUBDOMAIN=my-team     # macOS and Linux
$env:CLOUDFLARE_WORKERS_SUBDOMAIN = "my-team"   # Windows PowerShell
```

```sh
pnpm exec void deploy --platform cloudflare
```

**4. Create the owner account straight away.** Open the URL the deploy printed and sign
up. The first account is the owner and sign-up closes after it. Until you do this,
anyone who finds the URL could claim it.

**5. Connect Claude.** Add `<your URL>/mcp` to Claude as a custom connector, sign in and
approve it. In Claude Code:

```sh
claude mcp add --transport http postarella <your URL>/mcp
```

Then run `/mcp` in Claude Code to sign in.

The deploy writes `void.lock.json`, which records your account and resource IDs. Commit it
in your copy, together with your `void.config.ts` changes.

To update later, run `git pull`, `pnpm install` and `pnpm exec void deploy --platform
cloudflare`. If the pull conflicts in `void.config.ts` or `void.lock.json`, keep your own
version of the account, hostname and resource IDs.

### Deploy from a new machine or CI

Everything the deploy needs about the Cloudflare account is in Git (`void.config.ts` and
`void.lock.json`), so nothing is copied by hand and neither `void account login` nor
`void cloudflare login` is needed. Set these in the environment:

| Name                                             | Needed for                                                    |
| ------------------------------------------------ | ------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`                           | A token for the account in `void.config.ts`                   |
| `CLOUDFLARE_WORKERS_SUBDOMAIN`                   | The account's workers.dev subdomain, to check the new version |
| `INFISICAL_CLIENT_ID`, `INFISICAL_CLIENT_SECRET` | Pushing production secrets. Without them the push is skipped. |

```sh
pnpm install --frozen-lockfile
pnpm run deploy
```

A deploy can change `void.lock.json`. Commit it when it does.

The repository also deploys itself: `.github/workflows/deploy.yml` runs on every push to
`main`, after the CI checks, with the values above (`CLOUDFLARE_API_TOKEN`,
`CLOUDFLARE_WORKERS_SUBDOMAIN` and the Infisical pair) stored as secrets in a GitHub
Environment named `production`. Without them the deploy job is skipped.

```mermaid
flowchart LR
  push[Push to main] --> checks[CI checks] --> ready{Secrets set?}
  ready -- yes --> deploy[pnpm run deploy]
  ready -- no --> skip[Skipped with a notice]
```

## Connecting networks

Open **Connections** in the dashboard. Claude never sees any network credentials.

### Bluesky

Your handle and an app password (Settings, Privacy and security, App passwords). Sign-in
goes to `bsky.social`, so accounts on a self-hosted PDS are not supported yet.

### Mastodon

Your instance address and an access token from Preferences, Development, New application,
with the scopes `read:accounts`, `write:statuses` and `write:media`. Without
`write:media`, posts with images fail on Mastodon.

### Discord

A channel webhook URL (Edit Channel, Integrations, Webhooks, New Webhook, Copy Webhook
URL). Anyone with the URL can post to that channel, so treat it like a password.

### X

Optional. X is the only network that charges per post, so a deploy works without it.

1. Sign in at [console.x.com](https://console.x.com) and buy some API credits (X has no
   free allowance; a few dollars covers hundreds of plain posts).
2. Create an app of type **Web App** (a confidential client).
3. Add the callback URL `https://<your-url>/api/auth/callback/twitter`. The Connections
   page shows the exact address for your deploy. For local development X requires
   `127.0.0.1` rather than `localhost`.
4. Give the app's Client ID and Client Secret to the server, then deploy again:

   ```sh
   pnpm exec void secret put X_CLIENT_ID
   pnpm exec void secret put X_CLIENT_SECRET
   pnpm exec void deploy --platform cloudflare
   ```

5. On the Connections page, click **Connect X** and approve on X. Postarella asks for
   `tweet.read tweet.write users.read media.write offline.access`.

The **Check** button refreshes the X token, which is free. It confirms that X still
accepts the connection.

### Facebook, Instagram and YouTube

Not in 0.1.0, so there is nothing to set up. They are planned for later releases; see
`docs/roadmap/v1.md`.

## What it costs

| Service                    | Cost                                            |
| -------------------------- | ----------------------------------------------- |
| Cloudflare Workers, D1, R2 | Free plans, with the CPU caveat below           |
| Bluesky, Mastodon, Discord | Free                                            |
| X, plain post              | About **$0.015** per post                       |
| X, post containing a link  | About **$0.20** per post, roughly 13 times more |
| X, connecting the account  | About $0.01, once (one profile lookup)          |

**CPU caveat:** the Workers Free plan allows 10 ms of CPU time for each request and cron
run. Cloudflare says that sign-in and server-rendered pages often take 10 to 20 ms, and
Postarella has not been tried on a new Free account. Signing in is the likeliest problem,
because Void checks passwords with scrypt, which takes about 33 ms of CPU in a local
test of the Workers runtime. Expect to need the Workers Paid plan, from $5 a month. If
you see "exceeded CPU" (error 1102) when you sign in, upgrade and sign in again. The Free plan also allows 5
cron triggers per account, and Postarella uses one.

X prices are from docs.x.com, checked 2026-12-16. Cloudflare limits are from its Workers
limits page on the same day. Both can change.

## Known limits

- **X pricing:** each part of a thread is billed as a post. Compose warns before you
  schedule a link, and `schedule_post` returns the same warning to Claude. A bare domain
  such as `example.com` counts as a link.
- **X replies:** Postarella only replies to its own posts, to make threads. X restricts
  automated replies to other people.
- **Text length:** Bluesky 300 characters, X 280 (also for Premium accounts), Discord
  2000, Mastodon whatever your instance allows (read when you connect).
- **Images:** at most 4 per post; JPEG, PNG, GIF or WebP. Per image: Bluesky 2 MB, X
  5 MB, Discord 8 MB, Mastodon your instance's limit. Nothing is resized or converted.
- **Stored images:** 20 MB at most in the image store, whatever a network allows.
- **No video** on any network.

## Run it locally

```sh
pnpm install
pnpm run env               # writes .env with random local-only values
pnpm exec void db migrate  # creates the local database
pnpm run dev               # http://localhost:5173
pnpm run check             # format, lint, type checks and unit tests
```

The first visit to a page under `pnpm run dev` can fail while Vite is still bundling the
dependencies. Reload the page.

To try the whole Claude-style OAuth flow against a running server, create the owner
account with `POSTARELLA_EMAIL` and `POSTARELLA_PASSWORD` from `.env`, then:

```sh
pnpm run smoke:mcp http://localhost:5173
```

Against a deployed copy, set `POSTARELLA_EMAIL` and `POSTARELLA_PASSWORD` to your owner
account in the environment first.

`scripts/smoke-bluesky.ts` posts one real post to a throwaway Bluesky account. See
[`docs/MAINTAINING.md`](docs/MAINTAINING.md).

## More

- [`CONTRIBUTING.md`](CONTRIBUTING.md): how to contribute.
- [`SECURITY.md`](SECURITY.md): how to report a vulnerability.
- `docs/SPEC.md`: goals, stack, architecture and data model.
- `docs/roadmap/`: what is planned.
- `docs/DECISIONS.md`: why things are the way they are.
- [`docs/README.md`](docs/README.md): a map of every document.
- [`docs/MAINTAINING.md`](docs/MAINTAINING.md): how the maintainer deploys and keeps secrets.
- `AGENTS.md`: the working agreement for AI coding sessions.

## License

Postarella is licensed under the GNU Affero General Public License, version 3 or later
(AGPL-3.0-or-later). The full text is in [`LICENSE.md`](LICENSE.md).

In plain words (a summary, not legal advice):

- You can run it, read it, change it and share it, free of charge.
- Running your own deployment for yourself asks nothing more of you, changed or not.
- If you change it and let other people use your version over a network, you must offer
  them the source of your version under the same license.
- If you pass copies on, they stay under the AGPL and you include the source.
- It comes with no warranty.
