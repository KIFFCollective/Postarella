<script lang="ts">
  import type { Props } from "./index.server.ts";
  import { authClient } from "../client/auth.ts";

  let { ownerName, mcpUrl }: Props = $props();

  async function signOut() {
    await authClient.signOut();
    window.location.href = "/sign-in";
  }
</script>

<svelte:head>
  <title>Postarella</title>
</svelte:head>

<main>
  <h1>Postarella</h1>
  <p>One post, every slice. Hello, {ownerName}.</p>

  <h2>Connect Claude</h2>
  <p>Add Postarella to Claude as a custom connector with this URL:</p>
  <p><code>{mcpUrl}</code></p>
  <p>Claude will send you to a sign-in and approval screen here. Approve it, and you're set.</p>

  <button onclick={signOut}>Sign out</button>
</main>
