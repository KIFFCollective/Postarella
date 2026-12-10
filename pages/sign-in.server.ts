// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineHandler, type InferProps } from "void";
import { ownerExists } from "../server/owner.ts";
import { countUsers } from "../server/user-count.ts";

export type Props = InferProps<typeof loader>;

// Before the owner exists, this page creates the owner account instead of signing in.
export const loader = defineHandler(async (c) => {
  return { hasOwner: await ownerExists(() => countUsers(c)) };
});
