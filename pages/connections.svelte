<script lang="ts">
  import { Form, action, useForm } from "@void/svelte";
  import type { Props } from "./connections.server.ts";

  let { bluesky }: Props = $props();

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
</script>

<svelte:head>
  <title>Connections · Postarella</title>
</svelte:head>

<main>
  <header>
    <h1>Connections</h1>
    <nav><a href="/">Board</a> · <a href="/connections">Connections</a></nav>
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
    <h2>Mastodon, X and YouTube</h2>
    <p>Still aging. They arrive in later versions.</p>
  </section>
</main>
