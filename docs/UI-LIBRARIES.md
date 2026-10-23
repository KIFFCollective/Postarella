# Svelte UI library evaluation

Checked 2026-10-23 against the list at https://sveltekitui.com/libraries/ and the npm
registry. This is a shortlist for later, not a decision. SPEC section 6 still applies:
ask the maintainer before adding any of these.

## What we filtered on

1. **No Tailwind.** The maintainer prefers plain CSS.
2. **Works in a native Void app**, not SvelteKit. No `$app/*` imports, no SvelteKit-only
   peers. Void's Svelte pages render on the server and hydrate (Svelte 5), so client-side
   widgets work once hydrated.
3. **Svelte 5**, matching our `svelte@5.57.2`.
4. **AGPL-compatible license.** MIT, ISC, and Apache-2.0 all qualify.
5. **Maintained**: published in 2026, few runtime dependencies, no install-time scripts.

## Recommendation

**Use no library for v1.** The v1 dashboard (SPEC section 13) is server-rendered forms,
lists, and status badges. Plain Svelte, scoped `<style>` blocks, and one small file of
CSS custom properties cover it. Native HTML handles most of what libraries are used for:
`<dialog>` for modals, `<details>` for disclosure, the `popover` attribute for menus,
`<input type="datetime-local">` for the schedule time, and `prefers-color-scheme` for
dark mode.

If a real need comes up later, these are the picks:

| Need                                                     | Pick             | Why                                                                                                                                                                                                              |
| -------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Accessible interactive widgets (combobox, date picker)   | **Bits UI** 2.x  | Headless and unstyled, so we style it with our own CSS. Svelte 5 native, MIT, published this week, no SvelteKit coupling. Six small dependencies. Peer `@internationalized/date` is only needed for date widgets. |
| Icons                                                    | **@lucide/svelte** | ISC, Svelte 5 only, zero dependencies, one component per icon so unused ones tree-shake away. Use this package, not the older `lucide-svelte`.                                                                    |
| Toast notifications                                      | **svelte-sonner** | MIT, Svelte 5, one dependency (`runed`, which Bits UI also uses).                                                                                                                                               |

## Full results

### Possible later (no Tailwind)

| Library                        | Version, license       | Notes                                                                                                                                                       |
| ------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bits UI                        | 2.20.2, MIT            | Recommended headless option. See above.                                                                                                                     |
| AgnosUI (`svelte-headless`, `svelte-bootstrap`) | 0.11.0, MIT | Headless, with an optional Bootstrap-styled set. Pre-1.0. Needs the `tansu` store library as a peer. Only worth it if we ever want Bootstrap's look.          |
| Svelte Material UI (`@smui/*`) | 9.0.6, Apache-2.0      | Full styled kit, Svelte 5 runes. Themes are compiled from Sass, which adds a build step. Material look.                                                     |
| @lucide/svelte                 | 1.61.0, ISC            | Recommended icons.                                                                                                                                          |
| @tabler/icons-svelte           | 3.49.0, MIT            | Good icon alternative with a larger set. Depends on `@tabler/icons`.                                                                                        |
| phosphor-svelte                | 3.1.1, MIT             | Needs its own Vite plugin (`magic-string`, `estree-walker`). More moving parts than Lucide.                                                                 |
| svelte-sonner                  | 1.2.1, MIT             | Recommended toasts. (Not on the sveltekitui.com list; it replaces svelte-french-toast below.)                                                               |
| mode-watcher                   | 1.1.0, MIT             | Light/dark toggle. Works outside SvelteKit. Only needed if we add a manual theme switch; `prefers-color-scheme` alone needs nothing.                         |
| @humanspeak/svelte-headless-table | 7.0.1, MIT          | Headless tables. Only if the Board outgrows a plain `<table>`.                                                                                              |
| @humanspeak/svelte-purify      | 0.0.8, MIT             | DOMPurify wrapper. Only if we ever render untrusted HTML, which v1 does not.                                                                                |

### Rejected

| Library                                                                   | Reason                                                                                                                                         |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| shadcn-svelte, Skeleton, DaisyUI, Flowbite Svelte, Preline, Smelte, Svelte UX, SV Blocks, CN Blocks, SvelteBlocks | Built on Tailwind. (Svelte UX pulls in `@layerstack/tailwind`; Flowbite has `tailwindcss` as a peer.) SvelteBlocks is also paid.      |
| Carbon Components Svelte                                                  | Runs IBM telemetry in a `postinstall` script (`@ibm/telemetry-js`), opt-out only. Also still written in Svelte 4 syntax (no runes).            |
| Melt UI (`@melt-ui/svelte`)                                               | Last published March 2025. The Svelte 5 rewrite (`melt` 0.44) is pre-1.0 and lists `jest-axe`, a test tool, as a runtime dependency.          |
| Formsnap                                                                  | Requires `sveltekit-superforms`, which is built for SvelteKit.                                                                                  |
| svelte-french-toast                                                       | Svelte 3/4 only (peer `svelte ^3 \|\| ^4`). Use svelte-sonner.                                                                                  |
| Svelte Headless UI (`svelte-headlessui`, `@rgossiaux/svelte-headlessui`)  | Unmaintained: last releases January 2025 and June 2023.                                                                                        |
| Attractions                                                               | Svelte 3 only, needs Sass and `svelte-preprocess`.                                                                                             |
| Grail UI                                                                  | Svelte 3 only, last published 2023, no license field on npm.                                                                                   |
| SVAR Core, SvGrid                                                         | Freemium data grids built for large data sets. Far beyond what the dashboard needs.                                                            |
| Markstream, svelte-markdown, virtual-list, virtual-chat, svelte-motion, svelte-diff, json-view-lite | Solve problems the dashboard does not have (streaming chat, animation, diffs).                                  |
