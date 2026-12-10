// SPDX-License-Identifier: AGPL-3.0-or-later
// The type of a Drizzle client for Postarella's D1 database.
//
// Services take the client as their first argument instead of importing `db`
// themselves. Pages and MCP tools pass Void's request-scoped `db`; the dispatcher
// passes a primary-first client (SPEC section 9); tests pass an in-memory SQLite
// database.

import type { db } from "void/db";

export type Database = typeof db;
