<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { useForm } from "@void/svelte";
  import {
    Alert,
    Button,
    Card,
    Checkbox,
    CheckboxGroup,
    Field,
    Input,
    PageHeader,
    RadioGroup,
    Textarea,
  } from "@kiffcollective/ui";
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

  // The server keys a message about one network's own text by that input field.
  function overrideError(network: string): string | undefined {
    return (form.errors as Record<string, string | undefined>)[`text_overrides.${network}`];
  }

  // Shown before scheduling, as the roadmap asks (M3 definition of done).
  let xCostWarning = $derived(
    form.data.networks.includes("x") &&
      (hasLink(showOwnText && ownText.x?.trim() ? ownText.x : form.data.text) ||
        replies.some(hasLink)),
  );

  // The kit's CheckboxGroup lists values in the order they were ticked. Images and
  // networks are sent in the order shown, so put them back in that order.
  function inListOrder(ticked: string[], list: string[]) {
    return list.filter((value) => ticked.includes(value));
  }

  let mediaItems = $derived(
    media.map((item) => ({
      value: item.id,
      label: item.altText,
      disabled: form.data.media_ids.length >= 4 && !form.data.media_ids.includes(item.id),
    })),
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
        ([network, text]) =>
          showOwnText && form.data.networks.includes(network) && text.trim() !== "",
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
    <form class="kiff-stack" onsubmit={submit}>
      <Card title="Images" level={2}>
        <Field label="Post">
          <Textarea
            bind:value={form.data.text}
            rows={6}
            required={form.data.media_ids.length === 0}
          />
        </Field>

        {#if media.length > 0}
          <div class="media">
            <CheckboxGroup
              legend="Images"
              items={mediaItems}
              inline
              bind:value={
                () => form.data.media_ids,
                (ids) =>
                  (form.data.media_ids = inListOrder(
                    ids,
                    media.map((item) => item.id),
                  ))
              }
            >
              {#snippet item(option)}
                <img src={`/api/media/${option.value}`} alt={option.label} loading="lazy" />
                <small>{option.label || "No alt text. Add it on the Images page."}</small>
              {/snippet}
            </CheckboxGroup>
          </div>
          <p class="kiff-hint">
            Up to 4, sent in the order shown. Add more on the <a href="/images">Images</a> page.
          </p>
        {/if}
      </Card>

      <Card title="Thread" level={2}>
        {#each replies as _, index (index)}
          <div class="reply">
            <Field label={`Reply ${index + 1} (part ${index + 2} of the thread)`}>
              <Textarea bind:value={replies[index]} rows={4} />
            </Field>
            <Button variant="ghost" size="sm" onclick={() => replies.splice(index, 1)}>
              Remove reply {index + 1}
            </Button>
          </div>
        {/each}
        {#if replies.length < 9}
          <div class="reply">
            <Button onclick={() => replies.push("")}>Add a reply</Button>
            <p class="kiff-hint">
              Each reply goes out after the part above it is posted, for example to put the link in
              a reply.
            </p>
          </div>
        {/if}
      </Card>

      <Card title="Post to" level={2}>
        <CheckboxGroup
          legend="Post to"
          hideLegend
          inline
          items={networks.map((network) => ({
            value: network,
            label: NETWORK_NAMES[network] ?? network,
          }))}
          bind:value={
            () => form.data.networks,
            (ticked) => (form.data.networks = inListOrder(ticked, networks))
          }
        />

        <Checkbox label="Give some networks their own text" bind:checked={showOwnText} />
        {#if showOwnText}
          {#each form.data.networks as network (network)}
            <Field
              label={`${NETWORK_NAMES[network] ?? network} text (leave empty to use the post)`}
              error={overrideError(network)}
            >
              <Textarea bind:value={ownText[network]} rows={4} />
            </Field>
          {/each}
        {/if}
      </Card>

      <Card title="When" level={2}>
        <RadioGroup
          legend="When"
          hideLegend
          items={[
            { value: "soon", label: "Within a minute" },
            { value: "later", label: "At" },
          ]}
          bind:value={when}
        />
        {#if when === "later"}
          <Field label="Date and time" hint="Your browser's timezone.">
            <Input type="datetime-local" bind:value={localTime} required />
          </Field>
        {/if}
      </Card>

      {#if xCostWarning}<Alert variant="warning" title="Cost">{X_COST_WARNING}</Alert>{/if}

      <!-- By the button, not on a field: a server message can be about any part of the post. -->
      {#if form.errors.text}<Alert variant="danger">{form.errors.text}</Alert>{/if}
      {#if showOwnText && form.data.networks.some((network) => overrideError(network))}
        <Alert variant="danger">Change the network text marked above.</Alert>
      {/if}
      {#if form.errors.media_ids}<Alert variant="danger">{form.errors.media_ids}</Alert>{/if}
      {#if form.errors.networks}<Alert variant="danger">Pick at least one network.</Alert>{/if}
      {#if form.errors.scheduled_at}<Alert variant="danger">{form.errors.scheduled_at}</Alert>{/if}

      <div>
        <Button
          type="submit"
          variant="primary"
          disabled={form.pending || form.data.networks.length === 0}
        >
          {form.pending ? "Slicing…" : "Schedule"}
        </Button>
      </div>
    </form>
  {/if}
</Shell>

<style>
  form {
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
  /* Picture choices: the box above its thumbnail and alt text. */
  .media :global(.kiff-check) {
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
