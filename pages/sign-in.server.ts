import { defineHandler, type InferProps } from "void";
import { ownerExists } from "../server/owner.ts";
import { countUsers, getAuthInstance } from "../server/void-auth.ts";

export type Props = InferProps<typeof loader>;

// Before the owner exists, this page creates the owner account instead of signing in.
export const loader = defineHandler(async (c) => {
  const auth = getAuthInstance(c);
  return { hasOwner: await ownerExists(() => countUsers(auth)) };
});
