<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { useForm } from "@void/svelte";
  import Nav from "../client/Nav.svelte";
  import { NETWORK_NAMES } from "../client/networks.ts";
  import { X_COST_WARNING, hasLink } from "../client/x-cost.ts";
  import type { Props } from "./compose.server.ts";

  let { networks, media }: Props = $props();

  const form = useForm("/compose", {
    text: "",
    networks: [] as string[],
    scheduled_at: undefined as string | undefined,
    text_overrides: {} as Record<string, string>,
    media_ids: [] as string[],
    replies: [] as { text: string }[],
  });

  // Kept outside form.data and turned into the submitted values on send.
  let when = $state<"soon" | "later">("soon");
  let localTime = $state("");
  let ownText = $state<Record<string, string>>({});
  let showOwnText = $state(false);
  // Later parts of a thread. Compose offers text only; images and per-network text
  // for replies are available through the MCP tool.
  let replies = $state<string[]>([]);

  // Shown before scheduling, as the roadmap asks (M3 definition of done).
  let xCostWarning = $derived(
    form.data.networks.includes("x") &&
      (hasLink(showOwnText && ownText.x?.trim() ? ownText.x : form.data.text) ||
        replies.some(hasLink)),
  );

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    // A datetime-local value has no timezone. The browser reads it in your own
    // timezone, and toISOString() sends it as UTC with an explicit "Z", which the
    // server requires (SPEC section 8).
    form.data.scheduled_at =
      when === "later" && localTime ? new Date(localTime).toISOString() : undefined;
    form.data.text_overrides = Object.fromEntries(
      Object.entries(ownText).filter(
        ([network, text]) => showOwnText && form.data.networks.includes(network) && text.trim() !== "",
      ),
    );
    form.data.replies = replies.filter((text) => text.trim() !== "").map((text) => ({ text }));
    await form.post();
  }
</script>

<svelte:head>
  <title>Compose · Postarella</title>
</svelte:head>

<main>
  <header>
    <h1>Compose</h1>
    <Nav />
  </header>

  {#if networks.length === 0}
    <p>No networks yet. <a href="/connections">Connect one</a> first.</p>
  {:else}
    <form onsubmit={submit}>
      <label>
        Post
        <textarea bind:value={form.data.text} rows="6" required={form.data.media_ids.length === 0}></textarea>
      </label>

      {#if media.length > 0}
        <fieldset>
          <legend>Images (up to 4, in this order; add more on the <a href="/cellar">Cellar</a> page)</legend>
          <div class="media">
            {#each media as item (item.id)}
              <label>
                <input
                  type="checkbox"
                  value={item.id}
                  bind:group={form.data.media_ids}
                  disabled={form.data.media_ids.length >= 4 && !form.data.media_ids.includes(item.id)}
                />
                <img src={`/api/media/${item.id}`} alt={item.altText} loading="lazy" />
                <small>{item.altText || "No alt text. Add it on the Cellar page."}</small>
              </label>
            {/each}
          </div>
        </fieldset>
      {/if}

      {#each replies as _, index (index)}
        <label>
          Reply {index + 1} (part {index + 2} of the thread)
          <textarea bind:value={replies[index]} rows="4"></textarea>
        </label>
        <button type="button" onclick={() => replies.splice(index, 1)}>Remove reply {index + 1}</button>
      {/each}
      {#if replies.length < 9}
        <p>
          <button type="button" onclick={() => replies.push("")}>Add a reply</button>
          <small>Each reply goes out after the part above it is posted, for example to put the link in a reply.</small>
        </p>
      {/if}

      <fieldset>
        <legend>Slice it to</legend>
        {#each networks as network (network)}
          <label>
            <input type="checkbox" value={network} bind:group={form.data.networks} />
            {NETWORK_NAMES[network] ?? network}
          </label>
        {/each}
      </fieldset>

      <label>
        <input type="checkbox" bind:checked={showOwnText} />
        Give some networks their own text
      </label>
      {#if showOwnText}
        {#each form.data.networks as network (network)}
          <label>
            {NETWORK_NAMES[network] ?? network} text (leave empty to use the post)
            <textarea bind:value={ownText[network]} rows="4"></textarea>
          </label>
        {/each}
      {/if}

      <fieldset>
        <legend>When</legend>
        <label><input type="radio" value="soon" bind:group={when} /> Within a minute</label>
        <label><input type="radio" value="later" bind:group={when} /> At</label>
        {#if when === "later"}
          <input type="datetime-local" bind:value={localTime} required />
          <small>Your browser's timezone.</small>
        {/if}
      </fieldset>

      {#if xCostWarning}<p role="note"><strong>Cost:</strong> {X_COST_WARNING}</p>{/if}

      {#if form.errors.text}<p role="alert">{form.errors.text}</p>{/if}
      {#if form.errors.media_ids}<p role="alert">{form.errors.media_ids}</p>{/if}
      {#if form.errors.networks}<p role="alert">Pick at least one network.</p>{/if}
      {#if form.errors.scheduled_at}<p role="alert">{form.errors.scheduled_at}</p>{/if}

      <button disabled={form.pending || form.data.networks.length === 0}>
        {form.pending ? "Slicing…" : "Schedule"}
      </button>
    </form>
  {/if}
</main>

<style>
  .media {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
  }
  .media label {
    display: flex;
    flex-direction: column;
    width: 120px;
  }
  .media img {
    width: 120px;
    height: 120px;
    object-fit: contain;
    background: #eee;
  }
</style>
