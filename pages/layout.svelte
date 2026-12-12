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
