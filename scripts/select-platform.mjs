// SPDX-License-Identifier: AGPL-3.0-or-later
// `void secret` has no --platform flag. It reads the platform from .void/project.json,
// which Git ignores, so on a new machine or in CI it would ask for a Void login and
// scripts/secrets.mjs could not reach the Worker. Write the file when it is missing.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";

const file = ".void/project.json";
if (!existsSync(file)) {
  mkdirSync(".void", { recursive: true });
  writeFileSync(file, `${JSON.stringify({ platform: "cloudflare" }, null, 2)}\n`);
}
