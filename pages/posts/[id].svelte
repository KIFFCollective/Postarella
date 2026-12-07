<script lang="ts">
  import { action } from "@void/svelte";
  import LocalTime from "../../client/LocalTime.svelte";
  import Nav from "../../client/Nav.svelte";
  import { NETWORK_NAMES } from "../../client/networks.ts";
  import type { Props } from "./[id].server.ts";

  let { post }: Props = $props();

  let hasPending = $derived(post?.deliveries.some((d) => d.status === "pending") ?? false);

  async function cancel() {
    if (!post || !confirm("Cancel every slice of this post that has not been sent yet?")) return;
    await action("/posts/[id]?cancel", { params: { id: post.id } });
  }

  async function retry(network: string, error: string | null) {
    if (!post) return;
    // A stuck send may already be live; make the owner look first.
    if (error?.includes("may or may not") && !confirm("This may already be published. Retry anyway?")) {
      return;
    }
    await action("/posts/[id]?retry", { params: { id: post.id }, data: { network } });
  }
</script>

<svelte:head>
  <title>Post · Postarella</title>
</svelte:head>

<main>
  <header>
    <h1>Post</h1>
    <Nav />
  </header>

  {#if !post}
    <p>No post with this id. It may have been typed wrong.</p>
  {:else}
    <p>Created <LocalTime iso={post.createdAt} /></p>
    <blockquote style="white-space: pre-wrap">{post.text}</blockquote>
    {#each post.media as item (item.id)}
      <figure>
        <img src={`/api/media/${item.id}`} alt={item.altText} width="160" />
        <figcaption><small>{item.altText || "No alt text."}</small></figcaption>
      </figure>
    {/each}

    <h2>Slices</h2>
    <table>
      <thead>
        <tr><th>Network</th><th>Scheduled</th><th>Status</th><th>Text</th><th></th></tr>
      </thead>
      <tbody>
        {#each post.deliveries as slice (slice.id)}
          <tr>
            <td>{NETWORK_NAMES[slice.network] ?? slice.network}</td>
            <td><LocalTime iso={slice.scheduledAt} /></td>
            <td>
              {#if slice.status === "sent" && slice.remoteUrl}
                <a href={slice.remoteUrl} rel="noopener noreferrer" target="_blank">sent</a>
              {:else}
                {slice.status}
              {/if}
              {#if slice.error}<br /><small>{slice.error}</small>{/if}
            </td>
            <td>{slice.textOverride ? "Own text" : "Post text"}</td>
            <td>
              {#if slice.status === "failed"}
                <button onclick={() => retry(slice.network, slice.error)}>Retry</button>
              {/if}
            </td>
          </tr>
          {#if slice.textOverride}
            <tr><td></td><td colspan="4" style="white-space: pre-wrap">{slice.textOverride}</td></tr>
          {/if}
        {/each}
      </tbody>
    </table>

    {#if hasPending}
      <button onclick={cancel}>Cancel unsent slices</button>
    {/if}
  {/if}
</main>
