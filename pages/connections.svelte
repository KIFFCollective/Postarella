<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { Form, action, useForm } from "@void/svelte";
  import Shell from "../client/Shell.svelte";
  import { PageHeader } from "@kiffcollective/ui";
  import { authClient } from "../client/auth.ts";
  import type { Props } from "./connections.server.ts";

  let { bluesky, mastodon, discord, x, xConfigured, callbackUrl }: Props = $props();

  // Cleared after a successful save, so the app password does not stay on screen.
  const form = useForm(
    "/connections?connectBluesky",
    { identifier: "", appPassword: "" },
    { resetOnSuccess: true },
  );

  async function disconnectBluesky() {
    if (!confirm("Disconnect Bluesky? Scheduled Bluesky slices will fail until you reconnect.")) {
      return;
    }
    await action("/connections?disconnectBluesky");
  }

  let xError = $state("");
  let xChecked = $state(false);

  async function connectX() {
    xError = "";
    // Better Auth sends the browser to X, then back here when the owner approves.
    const { error } = await authClient.linkSocial({ provider: "twitter", callbackURL: "/connections" });
    if (error) xError = "Could not start connecting X. Check the X app settings and try again.";
  }

  async function disconnectX() {
    if (!confirm("Disconnect X? Scheduled X slices will fail until you reconnect.")) return;
    await action("/connections?disconnectX");
  }

  async function checkX() {
    xError = "";
    xChecked = false;
    const result = await action("/connections?checkX");
    if (result.errors?.x) xError = result.errors.x;
    else xChecked = true;
  }

  const mastodonForm = useForm(
    "/connections?connectMastodon",
    { instanceUrl: "", accessToken: "" },
    { resetOnSuccess: true },
  );

  async function disconnectMastodon() {
    if (!confirm("Disconnect Mastodon? Scheduled Mastodon slices will fail until you reconnect.")) {
      return;
    }
    await action("/connections?disconnectMastodon");
  }

  // Cleared after a successful save: the webhook URL is a secret.
  const discordForm = useForm(
    "/connections?connectDiscord",
    { webhookUrl: "" },
    { resetOnSuccess: true },
  );

  async function disconnectDiscord() {
    if (!confirm("Disconnect Discord? Scheduled Discord slices will fail until you reconnect.")) {
      return;
    }
    await action("/connections?disconnectDiscord");
  }
</script>

<svelte:head>
  <title>Connections · Postarella</title>
</svelte:head>

<Shell current="/connections">
  <PageHeader title="Connections" />

  <section>
    <h2>Bluesky</h2>
    {#if bluesky}
      <p>
        Connected as <strong>{bluesky.label}</strong>:
        {#if bluesky.healthy}
          ripe and ready.
        {:else}
          Bluesky refused the app password last time. Enter a new one below.
        {/if}
      </p>
      <button onclick={disconnectBluesky}>Disconnect</button>
    {:else}
      <p>Not connected yet.</p>
    {/if}

    <h3>{bluesky ? "Replace the app password" : "Connect Bluesky"}</h3>
    <ol>
      <li>
        In Bluesky, open <strong>Settings → Privacy and security → App passwords</strong> and
        add one named "Postarella". Leave direct messages off.
      </li>
      <li>Enter your handle and that app password here. Never use your main password.</li>
    </ol>
    <p>
      Postarella signs in once to check them, then stores them encrypted. Claude never sees
      them.
    </p>

    <Form {form}>
      <label>
        Handle
        <input
          bind:value={form.data.identifier}
          placeholder="you.bsky.social"
          autocomplete="username"
          required
        />
      </label>
      <label>
        App password
        <input
          type="password"
          bind:value={form.data.appPassword}
          placeholder="xxxx-xxxx-xxxx-xxxx"
          autocomplete="off"
          required
        />
      </label>
      <button disabled={form.pending}>{form.pending ? "Checking…" : "Connect"}</button>
    </Form>
    {#if form.recentlySuccessful}
      <p role="status">Bluesky connected.</p>
    {/if}
  </section>

  <section>
    <h2>Mastodon</h2>
    {#if mastodon}
      <p>
        Connected as <strong>{mastodon.label}</strong>:
        {#if mastodon.healthy}
          ripe and ready.
        {:else}
          Mastodon refused the access token last time. Enter a new one below.
        {/if}
      </p>
      <button onclick={disconnectMastodon}>Disconnect</button>
    {:else}
      <p>Not connected yet.</p>
    {/if}

    <h3>{mastodon ? "Replace the access token" : "Connect Mastodon"}</h3>
    <ol>
      <li>
        On your instance, open <strong>Preferences → Development → New application</strong>.
        Name it "Postarella" and tick only the <code>read:accounts</code>,
        <code>write:statuses</code> and <code>write:media</code> scopes (images need
        <code>write:media</code>).
      </li>
      <li>Save it, open it, and copy <strong>Your access token</strong>.</li>
      <li>Enter your instance address and that token here.</li>
    </ol>
    <p>
      Postarella checks the token, reads your instance's character limit, and stores the
      token encrypted. Reconnect if your instance changes its limit.
    </p>

    <Form form={mastodonForm}>
      <label>
        Instance
        <input bind:value={mastodonForm.data.instanceUrl} placeholder="mastodon.social" required />
      </label>
      <label>
        Access token
        <input
          type="password"
          bind:value={mastodonForm.data.accessToken}
          autocomplete="off"
          required
        />
      </label>
      <button disabled={mastodonForm.pending}>
        {mastodonForm.pending ? "Checking…" : "Connect"}
      </button>
    </Form>
    {#if mastodonForm.recentlySuccessful}
      <p role="status">Mastodon connected.</p>
    {/if}
  </section>

  <section>
    <h2>Discord</h2>
    {#if discord}
      <p>
        Connected to the webhook <strong>{discord.label}</strong>:
        {#if discord.healthy}
          ripe and ready.
        {:else}
          Discord refused the webhook last time; it may have been deleted. Paste a new one below.
        {/if}
      </p>
      <button onclick={disconnectDiscord}>Disconnect</button>
    {:else}
      <p>Not connected yet.</p>
    {/if}

    <h3>{discord ? "Replace the webhook" : "Connect Discord"}</h3>
    <ol>
      <li>
        In Discord, open the channel's <strong>Edit Channel → Integrations → Webhooks</strong>
        (or <strong>Server Settings → Integrations → Webhooks</strong>) and click
        <strong>New Webhook</strong>.
      </li>
      <li>Pick the channel, then click <strong>Copy Webhook URL</strong>.</li>
      <li>Paste that URL here.</li>
    </ol>
    <p>
      Anyone with the URL can post to that channel, so Postarella stores it encrypted and
      never shows it again. Posts never ping anyone. In an announcement channel, posts appear
      but are not published to following servers.
    </p>

    <Form form={discordForm}>
      <label>
        Webhook URL
        <input
          type="password"
          bind:value={discordForm.data.webhookUrl}
          placeholder="https://discord.com/api/webhooks/…"
          autocomplete="off"
          required
        />
      </label>
      <button disabled={discordForm.pending}>
        {discordForm.pending ? "Checking…" : "Connect"}
      </button>
    </Form>
    {#if discordForm.recentlySuccessful}
      <p role="status">Discord connected.</p>
    {/if}
  </section>

  <section>
    <h2>X</h2>
    {#if !xConfigured}
      <p>X is not set up on this Postarella. That is fine: it is optional.</p>
      <p>To add it, create an X developer app and give its keys to whoever runs this deploy:</p>
      <ol>
        <li>At <strong>console.x.com</strong>, create an app of type <strong>Web App</strong>.</li>
        <li>Add this callback URL: <code>{callbackUrl}</code></li>
        <li>
          Set its Client ID and Client Secret as <code>X_CLIENT_ID</code> and
          <code>X_CLIENT_SECRET</code>, then deploy again.
        </li>
        <li>Buy some X API credits. X charges per post (see the cost note below).</li>
      </ol>
    {:else if x}
      <p>
        Connected as <strong>{x.label}</strong>:
        {#if x.healthy}
          ripe and ready.
        {:else}
          X refused the saved access last time. Reconnect X.
        {/if}
      </p>
      <button onclick={checkX}>Check</button>
      <button onclick={connectX}>Reconnect</button>
      <button onclick={disconnectX}>Disconnect</button>
      {#if xChecked}<p role="status">X accepted the refresh. All good.</p>{/if}
    {:else}
      <p>Not connected yet.</p>
      <p>
        Postarella asks X for permission to read your profile, post and upload media for
        you. You approve it on X; Claude never sees the tokens.
      </p>
      <button onclick={connectX}>Connect X</button>
    {/if}
    {#if xError}<p role="alert">{xError}</p>{/if}
    <p>
      <strong>Cost:</strong> X charges about $0.015 per post, and about $0.20 for a post
      that contains a link. Checking the connection is free.
    </p>
  </section>

  <section>
    <h2>YouTube</h2>
    <p>Still aging. It arrives in a later version.</p>
  </section>
</Shell>
