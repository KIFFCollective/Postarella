<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import type { BoardProps } from "../pages/index.server.ts";
  import LocalTime from "./LocalTime.svelte";
  import Shell from "./Shell.svelte";
  import { PageHeader, TableScroll } from "@kiffcollective/ui";
  import { NETWORK_NAMES } from "./networks.ts";

  let { ownerName, mcpUrl, queue, hasConnections }: BoardProps = $props();
</script>

<svelte:head>
  <title>Board · Postarella</title>
</svelte:head>

<Shell current="/">
  <PageHeader title="Board" description={`One post, every network. Hello, ${ownerName}.`} />

  {#if !hasConnections}
    <p>No networks yet. <a href="/connections">Connect a network</a> to start slicing.</p>
  {/if}

  <h2>Coming up</h2>
  {#if queue.upcoming.length === 0}
    <p>Nothing on the board. <a href="/compose">Compose a post</a> or ask Claude.</p>
  {:else}
    <TableScroll label="Coming up">
      <table>
        <thead>
          <tr>
            <th>When</th>
            <th>Network</th>
            <th>Post</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {#each queue.upcoming as delivery (delivery.id)}
            <tr>
              <td><LocalTime iso={delivery.scheduledAt} /></td>
              <td>{NETWORK_NAMES[delivery.network] ?? delivery.network}</td>
              <td>
                <a href={`/posts/${delivery.postId}`}>{delivery.preview}</a>
                {#if delivery.part > 1}<small>(part {delivery.part})</small>{/if}
              </td>
              <td>
                {delivery.waitingForPart
                  ? `waiting for part ${delivery.waitingForPart}`
                  : delivery.status}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </TableScroll>
  {/if}

  <h2>Recently</h2>
  {#if queue.recent.length === 0}
    <p>No deliveries yet.</p>
  {:else}
    <TableScroll label="Recently sent">
      <table>
        <thead>
          <tr>
            <th>Updated</th>
            <th>Network</th>
            <th>Post</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {#each queue.recent as delivery (delivery.id)}
            <tr>
              <td><LocalTime iso={delivery.updatedAt} /></td>
              <td>{NETWORK_NAMES[delivery.network] ?? delivery.network}</td>
              <td>
                <a href={`/posts/${delivery.postId}`}>{delivery.preview}</a>
                {#if delivery.part > 1}<small>(part {delivery.part})</small>{/if}
              </td>
              <td>
                {#if delivery.status === "sent" && delivery.remoteUrl}
                  <a href={delivery.remoteUrl} rel="noopener noreferrer" target="_blank">sent</a>
                {:else}
                  {delivery.status}
                {/if}
                {#if delivery.error}<br /><small>{delivery.error}</small>{/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </TableScroll>
  {/if}

  <h2>Connect Claude</h2>
  <p>Add Postarella to Claude as a custom connector with this URL:</p>
  <p><code>{mcpUrl}</code></p>
  <p>Claude will send you to a sign-in and approval screen here. Approve it, and you're set.</p>
</Shell>
