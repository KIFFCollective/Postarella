// SPDX-License-Identifier: AGPL-3.0-or-later
// Row ids are UUID version 7: random, but they start with the creation time, so
// ids sort roughly in the order rows were made.

import { v7 } from "uuid";

export function newId(): string {
  return v7();
}
