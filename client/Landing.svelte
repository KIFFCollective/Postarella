<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!--
  The public landing page, shown at "/" to anyone who is not signed in. It is plain
  server-rendered HTML from the UI kit, so it reads fine without JavaScript. The only
  scripts are the kit's: the layout's theme setup and the theme toggle. No analytics, no
  external requests.
  Keep every claim here backed by README.md, docs/SPEC.md or the roadmap.
-->
<script lang="ts">
  import { version } from "../package.json";
  import {
    Badge,
    Button,
    Footer,
    Hero,
    LandingLayout,
    Navbar,
    Section,
    ThemeToggle,
  } from "@kiffcollective/ui";

  let { hasOwner }: { hasOwner: boolean } = $props();

  const repo = "https://github.com/KIFFCollective/Postarella";
  const kiffPage = "https://kiff.website/projects/postarella/";

  // The kit's Navbar marks a link as the current page when its path matches. A bare
  // "#today" has an empty path, which matches an empty `current`, so every link was
  // marked current. A "/" path avoids that and still scrolls within this page.
  const links = [
    { href: "/#today", label: "Today" },
    { href: "/#how", label: "How it works" },
    { href: "/#self-host", label: "Self-host" },
  ];

  const working = [
    "Bluesky, Mastodon, Discord and X (X is optional, and charges per post).",
    "Text, up to four images with alt text, and threads, on all four.",
    "Scheduling, with per-network status. A failed network is retried on its own.",
    "Seven MCP tools: schedule_post, list_queue, get_post, cancel_post, retry_failed, upload_media and list_connections.",
    "A dashboard: Board (the queue), Compose, Images, Connections and a page per post.",
    "One owner per deploy. The first account created is the owner, and sign-up then closes.",
  ];

  const planned = [
    "Facebook Page and Instagram, after 0.1.0 (roadmap M7). Instagram will need a JPEG image.",
    "YouTube uploads, after 0.1.0 (M8).",
  ];

  const notPlanned = [
    "Video on Bluesky, Mastodon, Discord or X. Only the planned YouTube adapter will take video.",
    "Teams, billing or a hosted version. One deploy has one owner.",
    "Writing the posts. The AI client drafts, Postarella delivers.",
    "Analytics, timelines, DMs or likes.",
  ];
</script>

<svelte:head>
  <title>Postarella: a self-hosted cross-posting router</title>
  <meta
    name="description"
    content="Postarella sends one post to several social networks. It runs on your own Cloudflare account, and an AI client such as Claude can schedule posts through its MCP server."
  />
</svelte:head>

<LandingLayout>
  {#snippet header()}
    <Navbar {links}>
      {#snippet brand()}Postarella{/snippet}
      {#snippet actions()}
        <ThemeToggle />
        <Button href="/sign-in" size="sm">
          {hasOwner ? "Owner sign-in" : "Set up this deploy"}
        </Button>
      {/snippet}
    </Navbar>
  {/snippet}

  <Hero
    eyebrow="Early, but it posts"
    title="Postarella"
    lead="A small cross-posting router that runs on your own Cloudflare account. Claude, or another MCP client, schedules a post, and Postarella sends it to each network you connected."
  >
    {#snippet actions()}
      <Button variant="primary" size="lg" href="#self-host">Deploy your own</Button>
      <Button size="lg" href={repo}>Source on GitHub</Button>
    {/snippet}
  </Hero>

  <Section id="why" title="Why it exists" narrow>
    <div class="kiff-stack">
      <p>
        You can ask an AI client to write a post, but someone still has to log in to each network
        and paste it in. Postarella gives the client one place to hand the post to, and it does the
        delivery.
      </p>
      <p>These are the choices the design makes, and why:</p>
      <ul>
        <li>
          <strong>You host it.</strong> It runs on your Cloudflare account and is meant to fit the
          free plans. There is no shared server, no account on someone else's service and no hosted
          version.
        </li>
        <li>
          <strong>The AI client never sees your network credentials.</strong> You type them into the
          dashboard. They are encrypted in your database (AES-256-GCM, with a key only your Worker
          has). The client gets an OAuth-protected MCP endpoint and can only call its seven tools.
        </li>
        <li>
          <strong>Each network is its own delivery.</strong> If Mastodon is down and Bluesky is up,
          Bluesky still posts, and you retry only Mastodon.
        </li>
        <li>
          <strong>It is small.</strong> The aim is code a hobbyist can read in an afternoon, with
          business logic in one service layer that the MCP tools and the dashboard both call.
        </li>
      </ul>
      <p>
        This page does not compare Postarella with other tools. Other posting tools exist, and some
        will suit you better, especially if you want a hosted service, a team workflow or networks
        that are not built here yet.
      </p>
    </div>
  </Section>

  <Section id="today" title="What works today, and what does not">
    <div class="landing-columns">
      <div class="landing-panel">
        <h3><Badge variant="success">Works</Badge></h3>
        <ul>
          {#each working as item (item)}<li>{item}</li>{/each}
        </ul>
      </div>
      <div class="landing-panel">
        <h3><Badge variant="warning">Planned, not built</Badge></h3>
        <ul>
          {#each planned as item (item)}<li>{item}</li>{/each}
        </ul>
      </div>
      <div class="landing-panel">
        <h3><Badge>Not planned</Badge></h3>
        <ul>
          {#each notPlanned as item (item)}<li>{item}</li>{/each}
        </ul>
      </div>
    </div>
    <p class="landing-note">
      <strong>Status:</strong> early. This is version {version}, which covers Bluesky, Mastodon,
      Discord and X. Until 1.0.0, minor versions may break things, so expect rough edges. It has
      been run on the maintainer's own deploy, and a clean deploy on a fresh Cloudflare account is
      still on the roadmap checklist.
    </p>
  </Section>

  <Section id="how" title="How it fits together">
    <div class="landing-flow">
      <figure class="landing-diagram" aria-labelledby="diagram-caption">
        <div class="landing-box">
          <strong>Claude</strong>
          <span>or another MCP client</span>
        </div>
        <p class="landing-arrow" aria-hidden="true"><span>MCP over HTTPS, OAuth sign-in</span></p>

        <div class="landing-box landing-box--wide">
          <strong>Your Worker on Cloudflare</strong>
          <ul>
            <li>MCP endpoint and dashboard</li>
            <li>Service layer: scheduling, status, retries</li>
            <li>A cron job every minute sends the posts that are due</li>
          </ul>
        </div>
        <p class="landing-arrow" aria-hidden="true"><span>stores in</span></p>

        <div class="landing-row">
          <div class="landing-box">
            <strong>D1</strong><span>posts, deliveries, encrypted credentials</span>
          </div>
          <div class="landing-box">
            <strong>R2</strong><span>your images, until they are sent</span>
          </div>
        </div>
        <p class="landing-arrow" aria-hidden="true">
          <span>each delivery goes out through an adapter</span>
        </p>

        <div class="landing-row">
          <div class="landing-box"><strong>Bluesky</strong></div>
          <div class="landing-box"><strong>Mastodon</strong></div>
          <div class="landing-box"><strong>Discord</strong></div>
          <div class="landing-box"><strong>X</strong><span>optional</span></div>
          <div class="landing-box landing-box--planned">
            <strong>Facebook, Instagram, YouTube</strong><span>planned</span>
          </div>
        </div>
        <figcaption id="diagram-caption">
          One post becomes one delivery per network. Dashed means planned and not built. The owner
          uses the dashboard in a browser, and it talks to the same Worker.
        </figcaption>
      </figure>
    </div>
  </Section>

  <Section
    id="self-host"
    title="Deploy your own"
    lead="About 10 minutes. This is a short version of the README, which has the full steps and the per-network setup."
    narrow
  >
    <div class="kiff-stack">
      <p>
        You need a Cloudflare account with R2 turned on (Cloudflare may ask for a payment method
        even for the free allowance), Node.js 24.22+ or 26.12+, pnpm and git.
      </p>
      <ol class="landing-steps">
        <li>
          <p>Get the code.</p>
          <pre><code>git clone {repo}.git
cd Postarella
pnpm install</code></pre>
        </li>
        <li>
          <p>Sign in to Cloudflare. This opens your browser.</p>
          <pre><code>pnpm exec void connect --platform cloudflare</code></pre>
        </li>
        <li>
          <p>
            Make an encryption key and store it. Keep a copy: if you lose it, you connect each
            network again.
          </p>
          <pre><code>node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
pnpm exec void secret put CREDENTIALS_KEY</code></pre>
        </li>
        <li>
          <p>
            In <code>void.config.ts</code>, set <code>cloudflare.routes</code> to
            <code>[]</code> (the file names the maintainer's hostname, which your account cannot
            use). Set <code>CLOUDFLARE_WORKERS_SUBDOMAIN</code> to your account's workers.dev
            subdomain, which the deploy uses to check the new version. Then deploy. This builds,
            creates the database and the bucket, applies the migrations and publishes the Worker.
          </p>
          <pre><code>export CLOUDFLARE_WORKERS_SUBDOMAIN=my-team
pnpm exec void deploy</code></pre>
        </li>
        <li>
          <p>
            Open the printed URL and create the owner account straight away. Until you do, anyone
            who finds the URL could claim it. Then add <code>&lt;your URL&gt;/mcp</code> to Claude
            as a custom connector.
          </p>
        </li>
      </ol>
      <p>
        Each network needs its own credentials, set up in the dashboard under Connections. X needs a
        paid developer account: about $0.015 per plain post, and about $0.20 for a post that
        contains a link, as checked on 2026-12-16. Bluesky, Mastodon and Discord are free.
      </p>
      <p>
        <Button variant="primary" href="{repo}#deploy">Full instructions in the README</Button>
      </p>
    </div>
  </Section>

  <Section id="licence" title="Licence and where to look" narrow>
    <div class="kiff-stack">
      <p>
        Postarella is free software under the GNU Affero General Public License, version 3 or later.
        If you run a modified copy as a service for other people, the AGPL asks you to offer them
        its source.
      </p>
      <ul>
        <li>
          <a href={repo}>The repository on GitHub</a>: code, README, roadmap and the log of design
          decisions.
        </li>
        <li>
          <a href="{repo}/blob/main/docs/SPEC.md">The design spec</a> and
          <a href="{repo}/blob/main/docs/roadmap/v1.md">the roadmap</a>.
        </li>
        <li>
          <a href={kiffPage}>Postarella on the KIFF site</a>. KIFF is a collective that works on
          free software.
        </li>
        <li><a href="{repo}/blob/main/SECURITY.md">Reporting a vulnerability</a>.</li>
      </ul>
      <p>
        Parts of the code were written with AI help, and people review it. KIFF says this openly on
        its
        <a href="https://kiff.website/about/">about page</a>.
      </p>
    </div>
  </Section>

  {#snippet footer()}
    <Footer
      tagline="One post, every network."
      githubUrl={repo}
      docsUrl="{repo}#readme"
      licenceUrl="https://www.gnu.org/licenses/agpl-3.0.html"
    >
      {#snippet brand()}<strong>Postarella</strong>{/snippet}
      {#snippet licence()}AGPL-3.0-or-later.{/snippet}
      {#snippet legal()}Version {version}, early. No analytics, no cookies on this page.{/snippet}
    </Footer>
  {/snippet}
</LandingLayout>

<style>
  /* Halves the kit's fluid vertical padding between sections, at every width. */
  :global(.kiff-section) {
    padding-block: calc(var(--kiff-space-section) / 2);
  }
  .landing-columns {
    display: grid;
    gap: var(--kiff-space-4);
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  }
  .landing-panel {
    border: var(--kiff-border-width) solid var(--kiff-border);
    border-radius: var(--kiff-radius-lg);
    background: var(--kiff-surface);
    padding: var(--kiff-space-4);
  }
  .landing-panel h3 {
    margin-block-start: 0;
  }
  .landing-panel ul {
    margin-block-end: 0;
    padding-inline-start: 1.2em;
  }
  .landing-note {
    margin-block-start: var(--kiff-space-6);
    max-inline-size: 46rem;
  }

  /* The architecture picture: plain boxes and labels, stacked top to bottom. */
  .landing-diagram {
    margin: 0;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--kiff-space-2);
  }
  .landing-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--kiff-space-3);
    justify-content: center;
  }
  .landing-box {
    display: flex;
    flex-direction: column;
    gap: var(--kiff-space-1);
    border: var(--kiff-border-width) solid var(--kiff-border-strong);
    border-radius: var(--kiff-radius-md);
    background: var(--kiff-surface);
    padding: var(--kiff-space-3) var(--kiff-space-4);
    text-align: center;
    flex: 1 1 9rem;
    font-size: var(--kiff-text-sm);
  }
  .landing-box span {
    color: var(--kiff-text-muted);
  }
  .landing-box ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .landing-box--wide {
    flex: none;
    inline-size: min(100%, 36rem);
    align-self: center;
  }
  .landing-box--planned {
    border-style: dashed;
  }
  .landing-diagram > .landing-box {
    flex: none;
    align-self: center;
    inline-size: min(100%, 20rem);
  }
  .landing-diagram > .landing-box--wide {
    inline-size: min(100%, 36rem);
  }
  .landing-arrow {
    margin: 0;
    text-align: center;
    color: var(--kiff-text-muted);
    font-size: var(--kiff-text-sm);
  }
  .landing-arrow::before {
    content: "↓ ";
  }
  .landing-diagram figcaption {
    margin-block-start: var(--kiff-space-3);
    color: var(--kiff-text-muted);
    font-size: var(--kiff-text-sm);
    max-inline-size: 46rem;
    align-self: center;
  }

  .landing-steps {
    padding-inline-start: 1.4em;
    display: flex;
    flex-direction: column;
    gap: var(--kiff-space-4);
  }
  .landing-steps p {
    margin-block: 0 var(--kiff-space-2);
  }
  pre {
    overflow-x: auto;
    margin: 0;
    padding: var(--kiff-space-3);
    border: var(--kiff-border-width) solid var(--kiff-border);
    border-radius: var(--kiff-radius-md);
    background: var(--kiff-surface);
    font-size: var(--kiff-text-sm);
  }
</style>
