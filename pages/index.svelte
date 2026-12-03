<script lang="ts">
  import type { Props } from "./index.server.ts";
  import { authClient } from "../client/auth.ts";

  let { ownerName, mcpUrl, queue, hasConnections }: Props = $props();

  async function signOut() {
    await authClient.signOut();
    window.location.href = "/sign-in";
  }

  // Times are stored in UTC. Shown in UTC too until the owner's timezone setting
  // arrives with the Compose page (M2).
  function formatTime(iso: string): string {
    return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
  }

  const networkNames: Record<string, string> = {
    bluesky: "Bluesky",
    mastodon: "Mastodon",
    x: "X",
    youtube: "YouTube",
  };
</script>

<svelte:head>
  <title>Board · Postarella</title>
</svelte:head>

<main>
  <header>
    <h1>Postarella</h1>
    <p>One post, every slice. Hello, {ownerName}.</p>
    <nav><a href="/">Board</a> · <a href="/connections">Connections</a></nav>
  </header>

  {#if !hasConnections}
    <p>No networks yet. <a href="/connections">Connect Bluesky</a> to start slicing.</p>
  {/if}

  <h2>Coming up</h2>
  {#if queue.upcoming.length === 0}
    <p>Nothing on the board. Ask Claude to schedule a post.</p>
  {:else}
    <table>
      <thead><tr><th>When</th><th>Network</th><th>Post</th><th>Status</th></tr></thead>
      <tbody>
        {#each queue.upcoming as slice (slice.id)}
          <tr>
            <td><time datetime={slice.scheduledAt}>{formatTime(slice.scheduledAt)}</time></td>
            <td>{networkNames[slice.network] ?? slice.network}</td>
            <td>{slice.preview}</td>
            <td>{slice.status}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}

  <h2>Recently</h2>
  {#if queue.recent.length === 0}
    <p>No slices served yet.</p>
  {:else}
    <table>
      <thead><tr><th>Updated</th><th>Network</th><th>Post</th><th>Status</th></tr></thead>
      <tbody>
        {#each queue.recent as slice (slice.id)}
          <tr>
            <td><time datetime={slice.updatedAt}>{formatTime(slice.updatedAt)}</time></td>
            <td>{networkNames[slice.network] ?? slice.network}</td>
            <td>{slice.preview}</td>
            <td>
              {#if slice.status === "sent" && slice.remoteUrl}
                <a href={slice.remoteUrl} rel="noopener noreferrer" target="_blank">sent</a>
              {:else}
                {slice.status}
              {/if}
              {#if slice.error}<br /><small>{slice.error}</small>{/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}

  <h2>Connect Claude</h2>
  <p>Add Postarella to Claude as a custom connector with this URL:</p>
  <p><code>{mcpUrl}</code></p>
  <p>Claude will send you to a sign-in and approval screen here. Approve it, and you're set.</p>

  <button onclick={signOut}>Sign out</button>
</main>
