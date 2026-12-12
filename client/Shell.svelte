<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- The dashboard shell for signed-in pages: the kit's top bar and sidebar around a page. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { DashboardLayout, ThemeToggle } from "@kiffcollective/ui";
  import LayoutList from "@lucide/svelte/icons/layout-list";
  import SquarePen from "@lucide/svelte/icons/square-pen";
  import Images from "@lucide/svelte/icons/images";
  import Cable from "@lucide/svelte/icons/cable";

  // `current` is the page's path. The sidebar uses it to mark where you are.
  let { current, children }: { current: string; children: Snippet } = $props();

  const groups = [
    {
      label: "Dashboard",
      items: [
        { href: "/", label: "Board", icon: LayoutList },
        { href: "/compose", label: "Compose", icon: SquarePen },
        { href: "/cellar", label: "Cellar", icon: Images },
        { href: "/connections", label: "Connections", icon: Cable },
      ],
    },
  ];
</script>

<DashboardLayout {groups} {current}>
  {#snippet brand()}Postarella{/snippet}
  {#snippet actions()}<ThemeToggle />{/snippet}
  {@render children()}
</DashboardLayout>
