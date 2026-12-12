# Upstream issues

Drafts of issues to report to the projects Postarella depends on. Each draft says
where it is going and whether it has been filed. When an issue is filed, add its link
here and in `docs/REFERENCES.md`.

---

## Void: public accessor for the Better Auth instance ("__voidAuth")

**Status: filed and fixed.** https://github.com/voidzero-dev/void/issues/661, closed
2026-11-08. Void 1.7.0 added `getAuth(c)` from `void/auth`. Postarella uses it since
the 1.12.2 upgrade on 2026-12-01.

---

## Void: Vitest fails when `voidPlugin()` is loaded

**Status: not filed, fixed upstream.** Reproduced on Void 1.4.0 ("depsOptimizer is
required in dev mode"). Void PR [#762](https://github.com/voidzero-dev/void/pull/762),
released in 1.8.0, fixed it: on 1.12.2 the tests pass with the Void plugins loaded, so
Postarella dropped its `VITEST` workaround on 2026-12-01. The full draft is in git
history if it ever regresses.

---

## Void 1.13.1: dev server refuses to start, "Worker var CREDENTIALS_KEY conflicts with a Cloudflare binding of the same name"

**Status: not filed (candidate for Operator).** Seen 2026-12-07 on main (838faf8) and on
the M4 branch. `pnpm run dev` (varlock run -- vp dev) stops in
`toNativeCloudflareConfig` (`void/dist/email-cloudflare-*.mjs`): an env value declared
in `env.ts` arrives both as a Worker binding and as a var, and the function throws on
the duplicate. Build, tests and `void deploy` are unaffected. Likely introduced by the
Void 1.12 → 1.13.1 bump (PR #4); not bisected.

## Preview URL answers 500, so `void deploy` fails readiness

Seen 2026-12-11 with Void 1.14.0. The uploaded version's preview URL returned Cloudflare's
"Worker threw exception" on every path, including `/__void/ready`. The same version served
normally on the workers.dev hostname with a `Cloudflare-Workers-Version-Overrides` header.
Preview URLs produce no logs, so the cause is not known. Workaround: `preview_urls: false`
in `void.config.ts`. Try turning it on again after a Void or Cloudflare change.
