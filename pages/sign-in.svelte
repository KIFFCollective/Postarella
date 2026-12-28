<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<script lang="ts">
  import { Button, Field, Input } from "@kiffcollective/ui";
  import type { Props } from "./sign-in.server.ts";
  import { authClient, followRedirect } from "../client/auth.ts";

  let { hasOwner }: Props = $props();

  let name = $state("");
  let email = $state("");
  let password = $state("");
  let errorMessage = $state("");
  let pending = $state(false);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    pending = true;
    errorMessage = "";

    const result = hasOwner
      ? await authClient.signIn.email({ email, password })
      : await authClient.signUp.email({ name, email, password });

    pending = false;
    if (result.error) {
      errorMessage = result.error.message ?? "Something went wrong. Please try again.";
      return;
    }
    // During an OAuth login (for example Claude connecting), the server answers
    // with the next step of that flow. Otherwise go to the dashboard.
    followRedirect(result.data);
  }
</script>

<svelte:head>
  <title>{hasOwner ? "Sign in" : "Create the owner account"} · Postarella</title>
</svelte:head>

<main class="kiff-prose">
  {#if hasOwner}
    <h1>Sign in</h1>
    <p>Welcome back to the cheese cave.</p>
  {:else}
    <h1>Create the owner account</h1>
    <p>
      This is a fresh Postarella. The first account becomes the owner, and sign-up closes right
      after. Nobody else can make an account here.
    </p>
  {/if}

  <form onsubmit={submit}>
    {#if !hasOwner}
      <Field label="Name"><Input bind:value={name} autocomplete="name" required /></Field>
    {/if}
    <Field label="Email">
      <Input type="email" bind:value={email} autocomplete="email" required />
    </Field>
    <Field label="Password">
      <Input
        type="password"
        bind:value={password}
        autocomplete={hasOwner ? "current-password" : "new-password"}
        minlength={8}
        required
      />
    </Field>
    {#if errorMessage}
      <p role="alert">{errorMessage}</p>
    {/if}
    <Button type="submit" variant="primary" disabled={pending}>
      {hasOwner ? "Sign in" : "Create owner account"}
    </Button>
  </form>
</main>
