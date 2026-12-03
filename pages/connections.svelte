<script lang="ts">
  import { Form, action, useForm } from "@void/svelte";
  import Nav from "../client/Nav.svelte";
  import type { Props } from "./connections.server.ts";

  let { bluesky, mastodon }: Props = $props();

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
</script>

<svelte:head>
  <title>Connections · Postarella</title>
</svelte:head>

<main>
  <header>
    <h1>Connections</h1>
    <Nav />
  </header>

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
        Name it "Postarella" and tick only the <code>read:accounts</code> and
        <code>write:statuses</code> scopes.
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
    <h2>X and YouTube</h2>
    <p>Still aging. They arrive in later versions.</p>
  </section>
</main>
