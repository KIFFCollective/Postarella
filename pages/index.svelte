<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import type { Props } from "./index.server.ts";
  import { authClient } from "../client/auth.ts";
  import LocalTime from "../client/LocalTime.svelte";
  import Shell from "../client/Shell.svelte";
  import { PageHeader } from "@kiffcollective/ui";
  import { NETWORK_NAMES } from "../client/networks.ts";

  let { ownerName, mcpUrl, queue, hasConnections }: Props = $props();

  async function signOut() {
    await authClient.signOut();
    window.location.href = "/sign-in";
  }

</script>

<svelte:head>
  <title>Board · Postarella</title>
</svelte:head>

<Shell current="/">
  <PageHeader title="Board" description={`One post, every slice. Hello, ${ownerName}.`} />

  {#if !hasConnections}
    <p>No networks yet. <a href="/connections">Connect a network</a> to start slicing.</p>
  {/if}

  <h2>Coming up</h2>
  {#if queue.upcoming.length === 0}
    <p>Nothing on the board. <a href="/compose">Compose a post</a> or ask Claude.</p>
  {:else}
    <table>
      <thead><tr><th>When</th><th>Network</th><th>Post</th><th>Status</th></tr></thead>
      <tbody>
        {#each queue.upcoming as slice (slice.id)}
          <tr>
            <td><LocalTime iso={slice.scheduledAt} /></td>
            <td>{NETWORK_NAMES[slice.network] ?? slice.network}</td>
            <td>
              <a href={`/posts/${slice.postId}`}>{slice.preview}</a>
              {#if slice.part > 1}<small>(part {slice.part})</small>{/if}
            </td>
            <td>{slice.waitingForPart ? `waiting for part ${slice.waitingForPart}` : slice.status}</td>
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
            <td><LocalTime iso={slice.updatedAt} /></td>
            <td>{NETWORK_NAMES[slice.network] ?? slice.network}</td>
            <td>
              <a href={`/posts/${slice.postId}`}>{slice.preview}</a>
              {#if slice.part > 1}<small>(part {slice.part})</small>{/if}
            </td>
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

  <!-- The div keeps the button its own width inside the shell's column layout. -->
  <div>
    <button onclick={signOut}>Sign out</button>
  </div>
</Shell>
