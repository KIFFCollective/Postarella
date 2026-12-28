<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { action, useForm } from "@void/svelte";
  import LocalTime from "../client/LocalTime.svelte";
  import Shell from "../client/Shell.svelte";
  import { Alert, Button, Card, Field, Input, PageHeader, Textarea } from "@kiffcollective/ui";
  import type { Props } from "./images.server.ts";

  let { media, maxAltText }: Props = $props();

  const upload = useForm("/images?upload", { file: null as File | null, alt_text: "" });
  let fileInput = $state<HTMLInputElement>();

  // Alt text being edited, by media id, and the last error for each image.
  let editing = $state<Record<string, string>>({});
  let errors = $state<Record<string, string>>({});

  async function send(event: SubmitEvent) {
    event.preventDefault();
    await upload.post();
    if (upload.wasSuccessful) {
      upload.data.file = null;
      upload.data.alt_text = "";
      if (fileInput) fileInput.value = "";
    }
  }

  async function saveAlt(id: string) {
    const result = await action("/images?alt", { data: { id, alt_text: editing[id] ?? "" } });
    if (result.ok) {
      delete editing[id];
      delete errors[id];
    } else {
      errors[id] = "The alt text was not saved. It may be too long.";
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this image? Posts already sent keep their copy.")) return;
    const result = await action("/images?delete", { data: { id } });
    if (!result.ok) errors[id] = "Not deleted. A post that has not been sent yet still uses it.";
  }

  function size(bytes: number): string {
    return bytes < 1024 * 1024
      ? `${Math.ceil(bytes / 1024)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
</script>

<svelte:head>
  <title>Images · Postarella</title>
</svelte:head>

<Shell current="/images">
  <PageHeader title="Images" />

  <div class="kiff-stack">
    <Card title="Add an image" level={2} class="upload">
      <form class="kiff-stack" onsubmit={send}>
        <Field label="Image" hint="JPEG, PNG, GIF or WebP, up to 20 MB." error={upload.errors.file}>
          <Input
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            bind:ref={fileInput}
            onchange={(event) => {
              upload.data.file = event.currentTarget.files?.[0] ?? null;
            }}
            required
          />
        </Field>
        <Field label="Alt text" hint="Describe the image for people who cannot see it.">
          <Textarea bind:value={upload.data.alt_text} rows={3} maxlength={maxAltText} />
        </Field>
        <p class="kiff-hint">
          Images are sent as they are, never resized. Bluesky takes up to 2 MB, X up to 5 MB.
        </p>
        <div>
          <Button type="submit" variant="primary" disabled={upload.pending || !upload.data.file}>
            {upload.pending ? "Uploading…" : "Upload"}
          </Button>
        </div>
      </form>
    </Card>

    <h2>Stored images</h2>
    {#if media.length === 0}
      <p>No images yet.</p>
    {:else}
      <ul class="kiff-grid media">
        {#each media as item (item.id)}
          <li>
            <Card>
              <img src={`/api/media/${item.id}`} alt={item.altText} loading="lazy" />
              <p class="kiff-hint">
                <code>{item.id}</code><br />
                {item.mime}, {size(item.bytes)}, added <LocalTime iso={item.createdAt} />
              </p>
              {#if item.id in editing}
                <Field label="Alt text">
                  <Textarea bind:value={editing[item.id]} rows={3} maxlength={maxAltText} />
                </Field>
                <div class="kiff-cluster">
                  <Button variant="primary" size="sm" onclick={() => saveAlt(item.id)}>
                    Save alt text
                  </Button>
                  <Button variant="ghost" size="sm" onclick={() => delete editing[item.id]}>
                    Cancel
                  </Button>
                </div>
              {:else}
                <p>
                  {#if item.altText}
                    <strong>Alt:</strong> {item.altText}
                  {:else}
                    <em>No alt text yet.</em>
                  {/if}
                </p>
                <div class="kiff-cluster">
                  <Button size="sm" onclick={() => (editing[item.id] = item.altText)}>
                    Edit alt text
                  </Button>
                  <Button variant="danger" size="sm" onclick={() => remove(item.id)}>Delete</Button>
                </div>
              {/if}
              {#if errors[item.id]}<Alert variant="danger">{errors[item.id]}</Alert>{/if}
            </Card>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</Shell>

<style>
  .kiff-stack :global(.upload) {
    max-inline-size: 45rem;
  }
  .media {
    --kiff-grid-min: 15rem;
    list-style: none;
    padding: 0;
    align-items: start;
  }
  .media li {
    margin: 0;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }
  .media p {
    margin: 0;
  }
  .media img {
    inline-size: 100%;
    block-size: 12rem;
    object-fit: contain;
    background: var(--kiff-neutral-3);
  }
</style>
