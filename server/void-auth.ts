// Access to the Better Auth instance that Void created for the current request.
//
// WHY THIS EXISTS: Better Auth's MCP helpers (`requireMcpAuth`, the discovery
// metadata handlers) need the auth instance itself. `void/auth` only exposes
// `getUser`, `getSession`, and `requireAuth`, not the instance.
//
// RISK: Void's auth middleware stores the instance on the Hono context under the
// key "__voidAuth". That key is internal to Void (checked in 1.2.1 and 1.4.0) and undocumented, so a Void
// upgrade could rename it. Every use goes through this one function so the failure
// is loud and the fix is in one place. Recorded in docs/DECISIONS.md. No Void issue asks
// for a public accessor yet (searched 2026-10-23); worth filing one.

import type { Context } from "hono";
import type { betterAuth } from "better-auth";

type AuthInstance = ReturnType<typeof betterAuth>;

const VOID_AUTH_CONTEXT_KEY = "__voidAuth";

export function getAuthInstance(c: Context): AuthInstance {
  const auth = (c as Context<{ Variables: Record<string, unknown> }>).get(VOID_AUTH_CONTEXT_KEY) as
    | AuthInstance
    | undefined;
  if (!auth) {
    throw new Error(
      `Void did not provide a Better Auth instance at "${VOID_AUTH_CONTEXT_KEY}". ` +
        "Check whether a Void upgrade changed its auth middleware.",
    );
  }
  return auth;
}

/** Counts user accounts through Better Auth's database adapter. */
export async function countUsers(auth: AuthInstance): Promise<number> {
  const context = await auth.$context;
  return context.adapter.count({ model: "user" });
}
