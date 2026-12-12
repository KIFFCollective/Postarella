<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { action, useForm } from "@void/svelte";
  import LocalTime from "../client/LocalTime.svelte";
  import Shell from "../client/Shell.svelte";
  import { PageHeader } from "@kiffcollective/ui";
  import type { Props } from "./cellar.server.ts";

  let { media, maxAltText }: Props = $props();

  const upload = useForm("/cellar?upload", { file: null as File | null, alt_text: "" });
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
    const result = await action("/cellar?alt", { data: { id, alt_text: editing[id] ?? "" } });
    if (result.ok) {
      delete editing[id];
      delete errors[id];
    } else {
      errors[id] = "The alt text was not saved. It may be too long.";
    }
  }

  async function remove(id: string) {
    if (!confirm("Delete this image? Posts already sent keep their copy.")) return;
    const result = await action("/cellar?delete", { data: { id } });
    if (!result.ok) errors[id] = "Not deleted. A post that has not been sent yet still uses it.";
  }

  function size(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
</script>

<svelte:head>
  <title>Cellar · Postarella</title>
</svelte:head>

<Shell current="/cellar">
  <PageHeader title="Cellar" />

  <form onsubmit={send}>
    <h2>Add an image</h2>
    <label>
      Image (JPEG, PNG, GIF or WebP, up to 20 MB)
      <input
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        bind:this={fileInput}
        onchange={(event) => {
          upload.data.file = event.currentTarget.files?.[0] ?? null;
        }}
        required
      />
    </label>
    <label>
      Alt text: describe the image for people who cannot see it
      <textarea bind:value={upload.data.alt_text} rows="3" maxlength={maxAltText}></textarea>
    </label>
    <p><small>Images are sent as they are, never resized. Bluesky takes up to 2 MB, X up to 5 MB.</small></p>
    {#if upload.errors.file}<p role="alert">{upload.errors.file}</p>{/if}
    <button disabled={upload.pending || !upload.data.file}>
      {upload.pending ? "Uploading…" : "Upload"}
    </button>
  </form>

  <h2>Stored images</h2>
  {#if media.length === 0}
    <p>No images yet.</p>
  {:else}
    <ul class="media">
      {#each media as item (item.id)}
        <li>
          <img src={`/api/media/${item.id}`} alt={item.altText} loading="lazy" />
          <div>
            <p>
              <code>{item.id}</code><br />
              {item.mime}, {size(item.bytes)}, added <LocalTime iso={item.createdAt} />
            </p>
            {#if item.id in editing}
              <label>
                Alt text
                <textarea bind:value={editing[item.id]} rows="3" maxlength={maxAltText}></textarea>
              </label>
              <button type="button" onclick={() => saveAlt(item.id)}>Save alt text</button>
              <button type="button" onclick={() => delete editing[item.id]}>Cancel</button>
            {:else}
              <p>
                {#if item.altText}<strong>Alt:</strong> {item.altText}{:else}<em>No alt text yet.</em>{/if}
              </p>
              <button type="button" onclick={() => (editing[item.id] = item.altText)}>Edit alt text</button>
              <button type="button" onclick={() => remove(item.id)}>Delete</button>
            {/if}
            {#if errors[item.id]}<p role="alert">{errors[item.id]}</p>{/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</Shell>

<style>
  .media {
    list-style: none;
    padding: 0;
  }
  .media li {
    display: flex;
    gap: 1rem;
    align-items: flex-start;
    margin-bottom: 1.5rem;
  }
  .media img {
    width: 160px;
    height: 160px;
    object-fit: contain;
    background: #eee;
  }
  textarea {
    width: 100%;
  }
</style>
