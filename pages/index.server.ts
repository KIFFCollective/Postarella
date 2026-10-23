import { defineHandler, type InferProps } from "void";
import { getUser } from "void/auth";
import { mcpResourceUrl } from "../server/mcp-resource.ts";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => {
  const user = getUser();
  if (!user) {
    return c.redirect("/sign-in");
  }
  return { ownerName: user.name, mcpUrl: mcpResourceUrl(c.req.url) };
});
