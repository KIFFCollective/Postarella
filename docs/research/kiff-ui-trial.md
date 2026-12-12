# Trial: the KIFF UI kit on the dashboard

Date: 2026-12-11. A trial, accepted and merged by the maintainer's decision. Screenshots are in
`docs/images/kiff-ui-trial/`.

The first round used kit commit `3ac287d` and found 12 gaps. The kit fixed them in
[kiff-ui PR 8](https://github.com/KIFFCollective/kiff-ui/pull/8). This document covers the
second round. It was run on that PR's head, `a3558ef`. PR 8 has since been merged, and the
pin is now the merge commit `42c724f`, whose files are identical to `a3558ef`.

## Recommendation

Adopt it. The problems that made "not yet" the first answer are fixed: no dev-server
settings, no CSS workaround, and sign-in, consent and Board lay out properly. What is left
is publishing versions, the size cost, and restyling Cellar and Connections.

## How it is consumed

```
"@kiffcollective/ui": "github:KIFFCollective/kiff-ui#42c724faa44a540b992fc6f5421efa6ade20d77d&path:/packages/ui"
```

pnpm downloads that commit from GitHub and records its integrity hash in the lockfile. No
Vite setting is needed, and `vite.config.ts` is the same as on `main`.

Drawbacks:

- No versions or changelog. Upgrading means picking a commit by hand, and dependency
  tools will not offer it.
- Installing needs GitHub to be reachable, and the commit has to stay in the repository.
- On the first `vp dev` after the dependency cache is cleared, the first page did not
  hydrate here; a reload fixed it. The kit's optional `optimizeDeps.include` did not change
  that in this app, so it is not set. It was not compared against `main`. `vp preview` was
  fine.

## Better

- A real shell: sidebar with the current page marked, icon rail, drawer on phones, skip
  link, theme switch with no flash, Sign out at the bottom of the sidebar.
- Phones show a phone layout, and the Board table scrolls inside itself, not the page.
- Dark mode exists.
- Compose is grouped into Wheel, Thread, Slice it to and When, with a warning box for the
  X cost and an announced error box.
- Sign-in and consent have spacing, a readable width and clear main buttons.

## Worse, or changed

- More JavaScript and CSS (table below).
- Cellar and Connections are in the shell but not restyled. Connections is still tight
  (headings, buttons and fields touch), and Cellar's file field and alt text label share a
  line, as before. `kiff-prose` or `kiff-stack` should fix both; that was not done here.
- Sign out moved from the bottom of the Board to the sidebar, so it is now on every
  dashboard page.
- The Images legend can no longer hold the Cellar link, so the link is in a line below.
- The theme switch still takes much of the phone top bar (not changed in the kit).

## Size

First load in a production build, KiB, raw (gzip in brackets). Includes shared chunks.

| Page    | JS before    | JS after     | CSS before | CSS after  |
| ------- | ------------ | ------------ | ---------- | ---------- |
| Compose | 118.7 (44.8) | 224.7 (78.3) | 0.3 (0.2)  | 54.2 (9.5) |
| Board   | 154.3 (57.4) | 196.5 (69.7) | 0          | 53.7 (9.3) |
| Sign in | 152.1 (56.3) | 164.4 (62.4) | 0          | 53.7 (9.3) |

The first round measured Compose at 75.3 and Board at 81.4 (gzip). Board is smaller now
because the auth client loads only when Sign out is clicked. The stylesheet is still all or
nothing, including pricing, chart and data table styles that Postarella does not use.

## The gaps from the first round

| #   | Gap                                       | Result here                                                                                                                                           |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `vp dev` broke with the kit installed     | Fixed. Settings removed. See the first-load note above.                                                                                               |
| 2   | `.svelte.ts` broke pre-bundling           | Fixed (no error with or without pre-bundling settings).                                                                                               |
| 3   | Oval checkboxes and radios                | Fixed. Override removed.                                                                                                                              |
| 4   | Plain buttons unstyled beside a `<style>` | Fixed. Cellar's buttons now match.                                                                                                                    |
| 5   | Plain markup lost its spacing             | Fixed where used (`kiff-prose`, `kiff-stack`). Pages that add no class are still tight.                                                               |
| 6   | `Checkbox` text only, no group            | Fixed. Images and networks use `CheckboxGroup`. It lists values in click order, so Compose re-sorts them.                                             |
| 7   | `Input` and `Textarea` binding and types  | Fixed for binding; the helper functions are gone. `bind:files` was not tried (Cellar unchanged), and `.svelte` types are not checked in this project. |
| 8   | No visible radio legend                   | Fixed. Compose hides it (`hideLegend`) under its card title.                                                                                          |
| 9   | `Field` errors not announced              | Fixed per the kit; the manual id wiring is gone. Compose keeps its error boxes by the button, so the error text itself was not tried.                 |
| 10  | Rail needed icons, no sidebar footer      | Fixed. `sidebarFooter` holds Sign out.                                                                                                                |
| 11  | No scrolling wrapper for tables           | Fixed. Board and Post use `TableScroll`.                                                                                                              |
| 12  | README adoption notes                     | Fixed: install from GitHub and the viewport tag.                                                                                                      |

## Follow-up: Cellar and Connections (2026-12-12)

Both pages now use the kit at the same pinned commit, so the notes above about them being
unstyled or tight are out of date. Checked in headless Edge with made-up data: upload with
and without alt text, editing alt text, delete, disconnecting a network, and a refused
Discord webhook URL, at desktop and phone width in light and dark. Not checked: a
successful connection to a real network, and X with its app keys set.

New gaps in the kit:

- `Input type="file"` has no styling of its own: the browser's button and text show.
- Plain `h3` is larger than a `Card` title at `level={2}`, so Connections sets it smaller.
- Void's `Form` prints its error unstyled; the page colors it (an app matter as much as a
  kit one).

## Still open

- No published versions (kiff-ui PR 8 describes what publishing needs).
- `CheckboxGroup` could offer list-order values, and a way to put markup (a link) in the
  legend or a hint under it.
- A disabled item and the four-image limit work, but the group has no `max` of its own.

## Own look choices kept

- The picture choices: box above a 120px uncropped thumbnail and its alt text.
- The Compose form's width.
- Cheese words in headings and buttons (copy, not style).
- The Cellar page's own styles, untouched.

## What was checked

`pnpm check` and `pnpm build`. In headless Edge with made-up data, under `vp dev`: two
images with and without alt text, a reply added and another removed, per-network text, a
set time, scheduling (checked on the post page), four of six images ticked out of order
(sent in list order, a fifth refused), a server error message, the theme choice surviving
navigation, the icon rail, the phone drawer, the consent screen for a throwaway client and
signing out. Under `vp preview`: hydration, adding a reply and signing out. Not checked:
pressing Approve or Deny, signing in by typing, a real screen reader, Firefox, Safari, a
real phone, and the Connections forms (untouched apart from the shell).
