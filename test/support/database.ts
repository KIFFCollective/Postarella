// SPDX-License-Identifier: AGPL-3.0-or-later
// An in-memory database for tests, so service code runs against real SQL.
//
// Void's `createDb` expects a Cloudflare D1 binding. This file provides a small
// stand-in for one, backed by Node's built-in SQLite (`node:sqlite`). D1 is SQLite,
// so the same SQL behaves the same way. It covers only the D1 methods Drizzle uses:
// prepare, bind, all, raw, run, first, batch and withSession.
//
// Every migration in db/migrations is applied, so tests see the real schema.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { createDb } from "void/db";
import type { Database } from "../../server/database.ts";

const MIGRATIONS_DIR = join(import.meta.dirname, "../../db/migrations");

export function createTestDatabase(): Database {
  const sqlite = new DatabaseSync(":memory:");
  applyMigrations(sqlite);
  return createDb(fakeD1(sqlite) as unknown as D1Database) as Database;
}

function applyMigrations(sqlite: DatabaseSync) {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));
  for (const file of files) {
    const statements = readFileSync(join(MIGRATIONS_DIR, file), "utf8").split(
      "--> statement-breakpoint",
    );
    for (const statement of statements) {
      if (statement.trim() !== "") sqlite.exec(statement);
    }
  }
}

function fakeD1(sqlite: DatabaseSync) {
  const prepare = (query: string, params: SQLInputValue[] = []) => ({
    bind: (...values: SQLInputValue[]) => prepare(query, values),
    all: async () => ({ results: sqlite.prepare(query).all(...params), success: true, meta: {} }),
    raw: async () => {
      const statement = sqlite.prepare(query);
      statement.setReturnArrays(true);
      return statement.all(...params);
    },
    run: async () => {
      const result = sqlite.prepare(query).run(...params);
      return { results: [], success: true, meta: { changes: Number(result.changes) } };
    },
    first: async () => sqlite.prepare(query).get(...params) ?? null,
  });

  const d1 = {
    prepare: (query: string) => prepare(query),
    // D1 runs a batch as one transaction; so does this.
    batch: async (statements: ReturnType<typeof prepare>[]) => {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.all());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
    withSession: () => ({ ...d1, getBookmark: () => null }),
  };
  return d1;
}
