<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Wraps every page: loads the UI kit stylesheet once and mounts its toaster. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import "@kiffcollective/ui/css";
  import { Toaster } from "@kiffcollective/ui";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
<Toaster />

<style>
  /* Workaround for a kit bug: its bare-button style (`button:not([class])`) also matches the
     buttons Bits UI renders for checkboxes and radios, and stretches them into tall ovals. */
  :global([data-checkbox-root]),
  :global([data-radio-group-item]) {
    min-height: 0;
  }
</style>
