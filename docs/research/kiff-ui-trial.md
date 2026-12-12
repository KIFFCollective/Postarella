# Trial: the KIFF UI kit on the dashboard

Date: 2026-12-11. Kit: `KIFFCollective/kiff-ui` at `3ac287d`. This is a trial for the
maintainer to judge, not a release. Screenshots are in `docs/images/kiff-ui-trial/`.

## Recommendation

Adopt it, but not yet. The shell and Compose are clearly better, mostly on phones and in
dark mode. Before moving the other pages over, the kit should fix gaps 1 to 4 below and
publish versions. Until then every app carries the same dev-server settings and
workarounds.

## How it is consumed

```
"@kiffcollective/ui": "github:KIFFCollective/kiff-ui#3ac287d1a4f7849c94d54c87cdb2e0a0a6fb21d9&path:/packages/ui"
```

pnpm downloads that commit from GitHub and records its integrity hash in the lockfile.

Drawbacks:

- No versions or changelog. Upgrading means picking a commit by hand, and dependency
  tools will not offer it.
- Installing needs GitHub to be reachable, and the commit has to stay in the repository.
- The kit arrives as source, so it behaves differently from the kit's own demo, which
  links it as a workspace package. Gaps 1 and 2 only show up this way.

## Better

- A real shell: sidebar with the current page marked, icon rail, drawer on phones, skip
  link, theme switch with no flash.
- Phone width works. Before, there was no viewport tag and phones showed a shrunken
  desktop page.
- Dark mode exists. Before, there was none.
- Compose is grouped into Wheel, Thread, Slice it to and When, with clear fields, a
  warning box for the X cost and an announced error box.

## Worse, or changed

- More JavaScript and CSS (table below).
- `pnpm dev` needs special settings in `vite.config.ts`.
- Other pages were moved into the shell but not restyled:
  - Board: tables and type look good. On a phone the queue table is wider than the
    screen and the page scrolls sideways.
  - Cellar: the file field and the alt text label share a line (as before), and its
    buttons keep the browser's look (gap 4).
  - Connections: readable, but headings, buttons and fields sit tight against each other
    (gap 5), and headings are large.
  - Post: same as Board.
  - Sign in and consent: no shell, and the content now touches the window edge, because
    the kit removes the browser's default margin.
- The theme switch takes most of the free width in the phone top bar.

## Size

First load in a production build, KiB, raw (gzip in brackets). Includes shared chunks.

| Page    | JS before    | JS after     | CSS before | CSS after  |
| ------- | ------------ | ------------ | ---------- | ---------- |
| Compose | 118.7 (44.8) | 218.4 (75.3) | 0.3 (0.2)  | 53.3 (9.4) |
| Board   | 154.3 (57.4) | 231.1 (81.4) | 0          | 52.5 (9.1) |
| Sign in | 152.1 (56.3) | 161.3 (60.5) | 0          | 52.5 (9.1) |

The stylesheet is all or nothing: it includes pricing, chart and data table styles that
Postarella does not use. The chart components are not in the JavaScript.

## Own look choices kept

The kit could not express these, so they stay in Postarella:

- The image picker: a checkbox, a 120px uncropped thumbnail and the alt text.
- Spacing and width of the Compose form, and the network checkboxes in a row.
- Cheese words in headings and buttons (copy, not style).
- The Cellar page's own styles, untouched.

## Kit gaps, bugs and friction

1. **`vp dev` breaks when the kit is installed rather than linked.** With defaults, every
   page returns 500 ("file does not exist ... in the optimize deps directory"), and pages
   do not hydrate (504 "Outdated Optimize Dep"). The fix is in `vite.config.ts`.
   `vp build` and `vp preview` are fine.
2. **The kit ships `.svelte.ts`.** Pre-bundling it up front
   (`optimizeDeps.include`) fails with a parse error in `toast.svelte.ts`. Publishing
   compiled `.svelte.js` with types (`svelte-package`) should cure this and gap 1.
3. **Checkboxes and radios render as tall ovals** (`kit-bug-oval-checkboxes.png`). The
   bare-button rule in `base.css`, `button:not([class])`, matches the buttons Bits UI
   renders, and its `min-height` wins. Postarella overrides it in `pages/layout.svelte`.
4. **The same rule misses plain buttons in any component with a `<style>` block**,
   because Svelte adds a class to them. Such pages get the browser's buttons.
5. **Plain markup loses its spacing.** The reset zeroes all margins and there is no
   stack or prose class for forms and articles.
6. **`Checkbox` takes a text label only** (no snippet) and has no group binding. The
   image picker stays native, and the network list needs a small function.
7. **`Textarea` and `Input` have a `""` fallback on `value`**, so Svelte rejects binding
   to a value that is still `undefined`. Their other props are typed `unknown`, and they
   do not expose `bind:this` or `files`, so the Cellar upload could not use `Input`.
8. **`RadioGroup` has no visible legend**, only an `aria-label`.
9. **`Field` errors are not announced** (no `role="alert"`), and the caller has to wire
   `aria-describedby` and `aria-invalid` by hand. Compose uses `Alert` for server errors.
10. **`DashboardLayout`** always offers the icon rail, so every item needs an icon. It
    has no sidebar footer for things like Sign out.
11. **No scrolling wrapper for plain tables**; only `DataTable` has one.
12. **Adoption notes in the README** cover only the workspace install. They should say
    how to install from outside and add the viewport tag to the `head` snippet.

## What was checked

`pnpm check` and `pnpm build`. In headless Edge with made-up data: two images with and
without alt text, a reply added and another removed, per-network text, a set time,
scheduling (checked on the post page), a server error message, the theme choice surviving
navigation, the icon rail and the phone drawer, under `vp dev`; hydration and adding a
reply under `vp preview`. Not checked: a real screen reader, Firefox, Safari, a real
phone, and the Connections forms (untouched apart from the shell).
