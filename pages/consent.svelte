<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { Alert, Button } from "@kiffcollective/ui";
  import type { Props } from "./consent.server.ts";
  import { authClient, followRedirect } from "../client/auth.ts";

  let props: Props = $props();

  let errorMessage = $state("");
  let pending = $state(false);

  async function answer(accept: boolean) {
    pending = true;
    errorMessage = "";
    // The OAuth client plugin adds the signed query from this page's URL.
    const result = await authClient.oauth2.consent({ accept });
    pending = false;
    if (result.error) {
      errorMessage = result.error.message ?? "Something went wrong. Please try again.";
      return;
    }
    // Back to the app that asked (for example Claude), with its answer.
    followRedirect(result.data);
  }
</script>

<svelte:head>
  <title>Approve access · Postarella</title>
</svelte:head>

<main class="kiff-prose">
  {#if !props.valid}
    <h1>This request looks wrong</h1>
    <p>
      The approval link is invalid or has been changed. Start the connection again from the app.
    </p>
  {:else}
    <h1>Let {props.clientName} use your Postarella?</h1>
    <p>
      It will be able to call Postarella's tools for you, such as listing connections and, later,
      scheduling posts. It never sees your network passwords or tokens.
    </p>
    <p>
      <small>Client ID: <code>{props.clientId}</code></small>
    </p>
    {#if props.scopes.length > 0}
      <p>Requested permissions:</p>
      <ul>
        {#each props.scopes as scope (scope)}
          <li><code>{scope}</code></li>
        {/each}
      </ul>
    {/if}
    {#if errorMessage}
      <Alert variant="danger">{errorMessage}</Alert>
    {/if}
    <div class="kiff-cluster">
      <Button variant="primary" disabled={pending} onclick={() => answer(true)}>Approve</Button>
      <Button disabled={pending} onclick={() => answer(false)}>Deny</Button>
    </div>
  {/if}
</main>
