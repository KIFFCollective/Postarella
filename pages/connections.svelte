<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { Form, action, useForm } from "@void/svelte";
  import Shell from "../client/Shell.svelte";
  import { Alert, Button, Card, Field, Input, PageHeader } from "@kiffcollective/ui";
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
    if (
      !confirm("Disconnect Bluesky? Scheduled Bluesky deliveries will fail until you reconnect.")
    ) {
      return;
    }
    await action("/connections?disconnectBluesky");
  }

  let xError = $state("");
  let xChecked = $state(false);

  async function connectX() {
    xError = "";
    // Better Auth sends the browser to X, then back here when the owner approves.
    const { error } = await authClient.linkSocial({
      provider: "twitter",
      callbackURL: "/connections",
    });
    if (error) xError = "Could not start connecting X. Check the X app settings and try again.";
  }

  async function disconnectX() {
    if (!confirm("Disconnect X? Scheduled X deliveries will fail until you reconnect.")) return;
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
    if (
      !confirm("Disconnect Mastodon? Scheduled Mastodon deliveries will fail until you reconnect.")
    ) {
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
    if (
      !confirm("Disconnect Discord? Scheduled Discord deliveries will fail until you reconnect.")
    ) {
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

  <div class="kiff-stack connections">
    <Card title="Bluesky" level={2}>
      {#if bluesky}
        <p>
          Connected as <strong>{bluesky.label}</strong>:
          {#if bluesky.healthy}
            ripe and ready.
          {:else}
            Bluesky refused the app password last time. Enter a new one below.
          {/if}
        </p>
        <div>
          <Button variant="danger" size="sm" onclick={disconnectBluesky}>Disconnect</Button>
        </div>
      {:else}
        <p>Not connected yet.</p>
      {/if}

      <h3>{bluesky ? "Replace the app password" : "Connect Bluesky"}</h3>
      <ol>
        <li>
          In Bluesky, open <strong>Settings → Privacy and security → App passwords</strong> and add
          one named "Postarella". Leave direct messages off.
        </li>
        <li>Enter your handle and that app password here. Never use your main password.</li>
      </ol>
      <p>
        Postarella signs in once to check them, then stores them encrypted. Claude never sees them.
      </p>

      <Form {form} class="kiff-stack">
        <Field label="Handle">
          <Input
            bind:value={form.data.identifier}
            placeholder="you.bsky.social"
            autocomplete="username"
            required
          />
        </Field>
        <Field label="App password">
          <Input
            type="password"
            bind:value={form.data.appPassword}
            placeholder="xxxx-xxxx-xxxx-xxxx"
            autocomplete="off"
            required
          />
        </Field>
        <div>
          <Button type="submit" variant="primary" disabled={form.pending}>
            {form.pending ? "Checking…" : "Connect"}
          </Button>
        </div>
      </Form>
      {#if form.recentlySuccessful}
        <Alert variant="success">Bluesky connected.</Alert>
      {/if}
    </Card>

    <Card title="Mastodon" level={2}>
      {#if mastodon}
        <p>
          Connected as <strong>{mastodon.label}</strong>:
          {#if mastodon.healthy}
            ripe and ready.
          {:else}
            Mastodon refused the access token last time. Enter a new one below.
          {/if}
        </p>
        <div>
          <Button variant="danger" size="sm" onclick={disconnectMastodon}>Disconnect</Button>
        </div>
      {:else}
        <p>Not connected yet.</p>
      {/if}

      <h3>{mastodon ? "Replace the access token" : "Connect Mastodon"}</h3>
      <ol>
        <li>
          On your instance, open <strong>Preferences → Development → New application</strong>. Name
          it "Postarella" and tick only the <code>read:accounts</code>,
          <code>write:statuses</code> and <code>write:media</code> scopes (images need
          <code>write:media</code>).
        </li>
        <li>Save it, open it, and copy <strong>Your access token</strong>.</li>
        <li>Enter your instance address and that token here.</li>
      </ol>
      <p>
        Postarella checks the token, reads your instance's character limit, and stores the token
        encrypted. Reconnect if your instance changes its limit.
      </p>

      <Form form={mastodonForm} class="kiff-stack">
        <Field label="Instance">
          <Input
            bind:value={mastodonForm.data.instanceUrl}
            placeholder="mastodon.social"
            required
          />
        </Field>
        <Field label="Access token">
          <Input
            type="password"
            bind:value={mastodonForm.data.accessToken}
            autocomplete="off"
            required
          />
        </Field>
        <div>
          <Button type="submit" variant="primary" disabled={mastodonForm.pending}>
            {mastodonForm.pending ? "Checking…" : "Connect"}
          </Button>
        </div>
      </Form>
      {#if mastodonForm.recentlySuccessful}
        <Alert variant="success">Mastodon connected.</Alert>
      {/if}
    </Card>

    <Card title="Discord" level={2}>
      {#if discord}
        <p>
          Connected to the webhook <strong>{discord.label}</strong>:
          {#if discord.healthy}
            ripe and ready.
          {:else}
            Discord refused the webhook last time; it may have been deleted. Paste a new one below.
          {/if}
        </p>
        <div>
          <Button variant="danger" size="sm" onclick={disconnectDiscord}>Disconnect</Button>
        </div>
      {:else}
        <p>Not connected yet.</p>
      {/if}

      <h3>{discord ? "Replace the webhook" : "Connect Discord"}</h3>
      <ol>
        <li>
          In Discord, open the channel's <strong>Edit Channel → Integrations → Webhooks</strong> (or
          <strong>Server Settings → Integrations → Webhooks</strong>) and click
          <strong>New Webhook</strong>.
        </li>
        <li>Pick the channel, then click <strong>Copy Webhook URL</strong>.</li>
        <li>Paste that URL here.</li>
      </ol>
      <p>
        Anyone with the URL can post to that channel, so Postarella stores it encrypted and never
        shows it again. Posts never ping anyone. In an announcement channel, posts appear but are
        not published to following servers.
      </p>

      <Form form={discordForm} class="kiff-stack">
        <Field label="Webhook URL">
          <Input
            type="password"
            bind:value={discordForm.data.webhookUrl}
            placeholder="https://discord.com/api/webhooks/…"
            autocomplete="off"
            required
          />
        </Field>
        <div>
          <Button type="submit" variant="primary" disabled={discordForm.pending}>
            {discordForm.pending ? "Checking…" : "Connect"}
          </Button>
        </div>
      </Form>
      {#if discordForm.recentlySuccessful}
        <Alert variant="success">Discord connected.</Alert>
      {/if}
    </Card>

    <Card title="X" level={2}>
      {#if !xConfigured}
        <p>X is not set up on this Postarella. That is fine: it is optional.</p>
        <p>To add it, create an X developer app and give its keys to whoever runs this deploy:</p>
        <ol>
          <li>
            At <strong>console.x.com</strong>, create an app of type <strong>Web App</strong>.
          </li>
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
        <div class="kiff-cluster">
          <Button size="sm" onclick={checkX}>Check</Button>
          <Button size="sm" onclick={connectX}>Reconnect</Button>
          <Button variant="danger" size="sm" onclick={disconnectX}>Disconnect</Button>
        </div>
        {#if xChecked}<Alert variant="success">X accepted the refresh. All good.</Alert>{/if}
      {:else}
        <p>Not connected yet.</p>
        <p>
          Postarella asks X for permission to read your profile, post and upload media for you. You
          approve it on X; Claude never sees the tokens.
        </p>
        <div><Button variant="primary" onclick={connectX}>Connect X</Button></div>
      {/if}
      {#if xError}<Alert variant="danger">{xError}</Alert>{/if}
      <p>
        <strong>Cost:</strong> X charges about $0.015 per post, and about $0.20 for a post that
        contains a link. Checking the connection is free.
      </p>
    </Card>

    <Card title="YouTube" level={2}>
      <p>Still aging. It arrives in a later version.</p>
    </Card>
  </div>
</Shell>

<style>
  .connections {
    max-inline-size: 45rem;
    overflow-wrap: anywhere;
  }
  .connections :global(:is(p, ol)) {
    margin: 0;
  }
  /* Sub-headings stay no larger than the card title above them. */
  .connections :global(h3) {
    font-size: var(--kiff-text-base);
    margin: 0;
  }
  /* Void's Form prints a refused connection here, with no styling of its own. */
  .connections :global([data-void-form-error]) {
    color: var(--kiff-danger-11);
    font-weight: var(--kiff-weight-medium);
  }
</style>
