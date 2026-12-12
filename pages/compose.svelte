<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { useForm } from "@void/svelte";
  import { Alert, Button, Card, Checkbox, Field, Input, PageHeader, RadioGroup, Textarea } from "@kiffcollective/ui";
  import Shell from "../client/Shell.svelte";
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

  // The kit's Checkbox takes a boolean, not `bind:group`, so list membership is set here.
  function toggleNetwork(network: string, on: boolean) {
    const others = form.data.networks.filter((name) => name !== network);
    form.data.networks = on ? [...others, network] : others;
  }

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

<Shell current="/compose">
  <PageHeader title="Compose" />

  {#if networks.length === 0}
    <Alert>No networks yet. <a href="/connections">Connect one</a> first.</Alert>
  {:else}
    <form onsubmit={submit}>
      <Card title="Wheel" level={2}>
        <Field label="Post">
          {#snippet children({ id })}
            <Textarea {id} bind:value={form.data.text} rows={6} required={form.data.media_ids.length === 0} />
          {/snippet}
        </Field>

        {#if media.length > 0}
          <!-- Plain checkboxes: the kit's Checkbox takes only a text label, not a picture. -->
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
      </Card>

      <Card title="Thread" level={2}>
        {#each replies as _, index (index)}
          <div class="reply">
            <Field label={`Reply ${index + 1} (part ${index + 2} of the thread)`}>
              {#snippet children({ id })}
                <Textarea {id} bind:value={replies[index]} rows={4} />
              {/snippet}
            </Field>
            <Button variant="ghost" size="sm" onclick={() => replies.splice(index, 1)}>
              Remove reply {index + 1}
            </Button>
          </div>
        {/each}
        {#if replies.length < 9}
          <div class="reply">
            <Button onclick={() => replies.push("")}>Add a reply</Button>
            <p class="kiff-hint">Each reply goes out after the part above it is posted, for example to put the link in a reply.</p>
          </div>
        {/if}
      </Card>

      <Card title="Slice it to" level={2}>
        <div class="networks" role="group" aria-label="Slice it to">
          {#each networks as network (network)}
            <Checkbox
              label={NETWORK_NAMES[network] ?? network}
              bind:checked={() => form.data.networks.includes(network), (on) => toggleNetwork(network, on)}
            />
          {/each}
        </div>

        <Checkbox label="Give some networks their own text" bind:checked={showOwnText} />
        {#if showOwnText}
          {#each form.data.networks as network (network)}
            <Field label={`${NETWORK_NAMES[network] ?? network} text (leave empty to use the post)`}>
              {#snippet children({ id })}
                <!-- Get and set functions: Textarea cannot bind to a value that is still undefined. -->
                <Textarea {id} bind:value={() => ownText[network] ?? "", (text) => (ownText[network] = text)} rows={4} />
              {/snippet}
            </Field>
          {/each}
        {/if}
      </Card>

      <Card title="When" level={2}>
        <RadioGroup
          legend="When"
          items={[{ value: "soon", label: "Within a minute" }, { value: "later", label: "At" }]}
          bind:value={when}
        />
        {#if when === "later"}
          <Field label="Date and time" hint="Your browser's timezone.">
            {#snippet children({ id, describedby })}
              <Input {id} aria-describedby={describedby} type="datetime-local" bind:value={localTime} required />
            {/snippet}
          </Field>
        {/if}
      </Card>

      {#if xCostWarning}<Alert variant="warning" title="Cost">{X_COST_WARNING}</Alert>{/if}

      <!-- Alerts, not Field errors: the server's message has to be announced when it arrives. -->
      {#if form.errors.text}<Alert variant="danger">{form.errors.text}</Alert>{/if}
      {#if form.errors.media_ids}<Alert variant="danger">{form.errors.media_ids}</Alert>{/if}
      {#if form.errors.networks}<Alert variant="danger">Pick at least one network.</Alert>{/if}
      {#if form.errors.scheduled_at}<Alert variant="danger">{form.errors.scheduled_at}</Alert>{/if}

      <div>
        <Button type="submit" variant="primary" disabled={form.pending || form.data.networks.length === 0}>
          {form.pending ? "Slicing…" : "Schedule"}
        </Button>
      </div>
    </form>
  {/if}
</Shell>

<style>
  /* The kit has no form-stack class, so the page sets its own spacing. */
  form {
    display: flex;
    flex-direction: column;
    gap: var(--kiff-space-4);
    max-inline-size: 45rem;
  }
  .reply {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--kiff-space-2);
  }
  .reply > :global(.kiff-field) {
    align-self: stretch;
  }
  .networks {
    display: flex;
    flex-wrap: wrap;
    gap: var(--kiff-space-4);
  }
  .media {
    display: flex;
    flex-wrap: wrap;
    gap: var(--kiff-space-4);
    margin-block-start: var(--kiff-space-2);
  }
  .media label {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--kiff-space-1);
    width: 120px;
  }
  .media img {
    width: 120px;
    height: 120px;
    object-fit: contain;
    background: var(--kiff-neutral-3);
  }
</style>
