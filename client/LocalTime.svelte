<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!--
  Shows a stored UTC time in the viewer's own timezone. The server renders the UTC
  value (it does not know the browser's timezone); the browser then replaces it.
-->
<script lang="ts">
  let { iso }: { iso: string } = $props();

  let text = $state("");

  $effect(() => {
    text = new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  });
</script>

<time datetime={iso}>{text || `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`}</time>
