# Upstream issues

Drafts of issues to report to the projects Postarella depends on. Each draft says
where it is going and whether it has been filed. When an issue is filed, add its link
here and in `docs/REFERENCES.md`.

---

## Void: public accessor for the Better Auth instance ("__voidAuth")

**Status: filed and fixed.** https://github.com/voidzero-dev/void/issues/661, closed
2026-11-08. Void 1.7.0 added `getAuth(c)` from `void/auth`. Postarella still reads
`__voidAuth` until it upgrades Void (see `docs/TODO.md`).

---

## Void: Vitest fails when `voidPlugin()` is loaded

**Status (2026-12-01): drafted, do not file yet.** Void PR
[#762](https://github.com/voidzero-dev/void/pull/762) ("fix(vitest): run app tests
without starting the Worker", merged 2026-11-09, released in 1.8.0) looks like the fix.
After Postarella upgrades past 1.8.0, remove the `isUnitTest` switch in `vite.config.ts`
and run `npm test`. File this only if it still fails. No matching issue existed on
2026-12-01 (searched "vitest" and "depsOptimizer").

**Repo:** voidzero-dev/void

**Title:** Vitest fails with "depsOptimizer is required in dev mode" when `voidPlugin()` is in the Vite config

**Body:**

### What happens

With `voidPlugin()` in `vite.config.ts`, `vp test run` fails before any test runs. Void
starts its dev Worker (it applies Better Auth migrations) and the Cloudflare runner then
throws:

```
[void] Applied Better Auth migrations

⎯⎯⎯⎯⎯⎯⎯ Startup Error ⎯⎯⎯⎯⎯⎯⎯⎯
Error: AssertionError: depsOptimizer is required in dev mode
    at runInRunnerObject (workers/runner-worker/index.js:107:3)
    at getWorkerEntryExportTypes (workers/runner-worker/index.js:252:24)
    at null.<anonymous> (workers/runner-worker/index.js:356:37)
    at maybeCaptureError (workers/runner-worker/index.js:51:10) {
  [cause]: undefined
}
```

### Expected

Unit tests of plain functions run with the app's normal Vite config. Void should not
start a Worker or run migrations under Vitest, or the testing docs should say to leave
the plugin out.

### Reproduce

1. Native Void app with auth (`auth.ts`) and Svelte pages.
2. `vite.config.ts`:

   ```ts
   import { defineConfig } from "vite-plus";
   import { voidPlugin } from "void";
   import { voidSvelte } from "@void/svelte/plugin";

   export default defineConfig({
     plugins: [voidPlugin(), voidSvelte()],
     test: { include: ["test/**/*.test.ts"] },
   });
   ```

3. Add any plain test, for example `test/sum.test.ts` that checks `1 + 1 === 2`.
4. Run `vp test run`.

### Workaround

Skip the Void plugins when Vitest sets `VITEST=true`:

```ts
const isUnitTest = process.env.VITEST === "true";
export default defineConfig({
  plugins: isUnitTest ? [] : [voidPlugin(), voidSvelte()],
});
```

### Environment

- void 1.4.0, @void/svelte 1.4.0, vite-plus 1.4.0
- Node.js 25.9.0, Windows 11
