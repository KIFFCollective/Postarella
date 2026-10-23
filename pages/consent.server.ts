// The OAuth consent screen: the owner approves (or denies) an app such as Claude
// acting on their behalf. Better Auth sends the browser here with a signed query
// string (client_id, scope, and a signature).

import { defineHandler, type InferProps } from "void";
import { getUser } from "void/auth";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { getAuthInstance } from "../server/void-auth.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler(async (c) => {
  const query = new URL(c.req.url).search.slice(1);

  // Only the owner can sign in, so any signed-in user is the owner.
  if (!getUser()) {
    return c.redirect(`/sign-in?${query}`);
  }

  // The consent endpoint checks the signature again when the owner answers. Checking
  // here as well means we never display client details that were tampered with.
  const auth = getAuthInstance(c);
  const context = await auth.$context;
  if (!(await verifyOAuthQueryParams(query, context.secret))) {
    return { valid: false as const };
  }

  const clientId = c.req.query("client_id") ?? "";
  const client = await context.adapter.findOne<{ name?: string | null }>({
    model: "oauthClient",
    where: [{ field: "clientId", value: clientId }],
  });

  return {
    valid: true as const,
    clientName: client?.name || "An unnamed app",
    clientId,
    scopes: (c.req.query("scope") ?? "").split(" ").filter(Boolean),
  };
});
