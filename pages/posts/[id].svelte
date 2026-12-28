<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { action } from "@void/svelte";
  import LocalTime from "../../client/LocalTime.svelte";
  import Shell from "../../client/Shell.svelte";
  import { PageHeader, TableScroll } from "@kiffcollective/ui";
  import { NETWORK_NAMES } from "../../client/networks.ts";
  import type { Props } from "./[id].server.ts";

  let { post }: Props = $props();

  let hasPending = $derived(post?.deliveries.some((d) => d.status === "pending") ?? false);

  async function cancel() {
    if (!post || !confirm("Cancel every delivery of this post that has not been sent yet?")) return;
    await action("/posts/[id]?cancel", { params: { id: post.id } });
  }

  let threaded = $derived((post?.replies.length ?? 0) > 0);

  async function retry(network: string, part: number, error: string | null) {
    if (!post) return;
    // A stuck send may already be live; make the owner look first.
    if (
      error?.includes("may or may not") &&
      !confirm("This may already be published. Retry anyway?")
    ) {
      return;
    }
    await action("/posts/[id]?retry", { params: { id: post.id }, data: { network, part } });
  }
</script>

<svelte:head>
  <title>Post · Postarella</title>
</svelte:head>

<Shell current="/">
  <PageHeader title="Post" />

  {#if !post}
    <p>No post with this id. It may have been typed wrong.</p>
  {:else}
    <p>Created <LocalTime iso={post.createdAt} /></p>
    {#each [{ part: 1, text: post.text, media: post.media }, ...post.replies] as part (part.part)}
      {#if threaded}<h3>Part {part.part}</h3>{/if}
      <blockquote style="white-space: pre-wrap">{part.text}</blockquote>
      {#each part.media as item (item.id)}
        <figure>
          <img src={`/api/media/${item.id}`} alt={item.altText} width="160" />
          <figcaption><small>{item.altText || "No alt text."}</small></figcaption>
        </figure>
      {/each}
    {/each}

    <h2>Deliveries</h2>
    <TableScroll label="Deliveries">
      <table>
        <thead>
          <tr>
            {#if threaded}<th>Part</th>{/if}
            <th>Network</th>
            <th>Scheduled</th>
            <th>Status</th>
            <th>Text</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {#each post.deliveries as delivery (delivery.id)}
            <tr>
              {#if threaded}<td>{delivery.part}</td>{/if}
              <td>{NETWORK_NAMES[delivery.network] ?? delivery.network}</td>
              <td><LocalTime iso={delivery.scheduledAt} /></td>
              <td>
                {#if delivery.status === "sent" && delivery.remoteUrl}
                  <a href={delivery.remoteUrl} rel="noopener noreferrer" target="_blank">sent</a>
                {:else if delivery.waitingForPart}
                  waiting for part {delivery.waitingForPart}
                {:else}
                  {delivery.status}
                {/if}
                {#if delivery.error}<br /><small>{delivery.error}</small>{/if}
              </td>
              <td>{delivery.textOverride ? "Own text" : threaded ? "Part text" : "Post text"}</td>
              <td>
                {#if delivery.status === "failed"}
                  <button onclick={() => retry(delivery.network, delivery.part, delivery.error)}>
                    Retry
                  </button>
                {/if}
              </td>
            </tr>
            {#if delivery.textOverride}
              <tr>
                <td></td>
                <td colspan={threaded ? 5 : 4} style="white-space: pre-wrap">
                  {delivery.textOverride}
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </TableScroll>

    {#if hasPending}
      <button onclick={cancel}>Cancel unsent deliveries</button>
    {/if}
  {/if}
</Shell>
