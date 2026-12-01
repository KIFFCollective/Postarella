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
