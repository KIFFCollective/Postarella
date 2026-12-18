<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- The root route: the landing page for visitors, the Board for the signed-in owner. -->
<script lang="ts">
  import type { Props } from "./index.server.ts";
  import Board from "../client/Board.svelte";
  import Landing from "../client/Landing.svelte";

  let props: Props = $props();
</script>

{#if props.signedIn}
  <Board
    ownerName={props.ownerName}
    mcpUrl={props.mcpUrl}
    queue={props.queue}
    hasConnections={props.hasConnections}
  />
{:else}
  <Landing hasOwner={props.hasOwner} />
{/if}
