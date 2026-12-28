<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- The dashboard shell for signed-in pages: the kit's top bar and sidebar around a page. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { Button, DashboardLayout, ThemeToggle } from "@kiffcollective/ui";
  import LayoutList from "@lucide/svelte/icons/layout-list";
  import SquarePen from "@lucide/svelte/icons/square-pen";
  import Images from "@lucide/svelte/icons/images";
  import Cable from "@lucide/svelte/icons/cable";
  import LogOut from "@lucide/svelte/icons/log-out";

  // `current` is the page's path. The sidebar uses it to mark where you are.
  let { current, children }: { current: string; children: Snippet } = $props();

  const groups = [
    {
      label: "Dashboard",
      items: [
        { href: "/", label: "Board", icon: LayoutList },
        { href: "/compose", label: "Compose", icon: SquarePen },
        { href: "/images", label: "Images", icon: Images },
        { href: "/connections", label: "Connections", icon: Cable },
      ],
    },
  ];

  // Loaded on click, so dashboard pages do not all carry the auth client.
  async function signOut() {
    const { authClient } = await import("./auth.ts");
    await authClient.signOut();
    window.location.href = "/sign-in";
  }
</script>

<DashboardLayout {groups} {current}>
  {#snippet brand()}Postarella{/snippet}
  {#snippet actions()}<ThemeToggle />{/snippet}
  {#snippet sidebarFooter({ rail })}
    <Button
      variant="ghost"
      icon={rail}
      aria-label={rail ? "Sign out" : undefined}
      onclick={signOut}
    >
      <LogOut aria-hidden="true" size={20} />
      {#if !rail}Sign out{/if}
    </Button>
  {/snippet}
  {@render children()}
</DashboardLayout>
