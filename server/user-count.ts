// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Context } from "hono";
import { getAuth } from "void/auth";

/** Counts user accounts through Better Auth's database adapter. */
export async function countUsers(c: Context): Promise<number> {
  const context = await getAuth(c).$context;
  return context.adapter.count({ model: "user" });
}
