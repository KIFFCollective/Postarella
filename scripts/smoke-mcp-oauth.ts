// SPDX-License-Identifier: AGPL-3.0-or-later
// Manual smoke test: the full OAuth + MCP flow that Claude performs, run against a
// Postarella URL. Never runs in CI.
//
// Usage (Node 23+ runs TypeScript directly):
//   POSTARELLA_EMAIL=you@example.com POSTARELLA_PASSWORD=... \
//     node scripts/smoke-mcp-oauth.ts https://your-postarella.example
//
// Credentials come from environment variables so they stay out of shell history
// arguments. The script prints pass/fail per step and never prints tokens, cookies,
// or passwords.
//
// Side effect: each run registers one OAuth client (named "Postarella smoke test").

import { createHash, randomBytes } from "node:crypto";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
const email = process.env.POSTARELLA_EMAIL ?? "";
const password = process.env.POSTARELLA_PASSWORD ?? "";
if (!base || !email || !password) {
  console.error(
    "Usage: POSTARELLA_EMAIL=... POSTARELLA_PASSWORD=... node scripts/smoke-mcp-oauth.ts <base-url>",
  );
  process.exit(2);
}

const resource = `${base}/mcp`;
const redirectUri = "http://127.0.0.1:33418/callback";

function step(name: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  ${detail}` : ""}`);
  if (!ok) process.exit(1);
}

function base64Url(bytes: Buffer): string {
  return bytes.toString("base64url");
}

/** Better Auth answers some browser-style steps with JSON `{ url }` instead of a 302. */
async function nextLocation(response: Response): Promise<string> {
  const location = response.headers.get("location");
  if (location) return location;
  const body = (await response.json().catch(() => ({}))) as { url?: string };
  return body.url ?? "";
}

// 1. Sign in as the owner to get a session cookie.
const signIn = await fetch(`${base}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: base },
  body: JSON.stringify({ email, password }),
});
const cookie = signIn.headers
  .getSetCookie()
  .map((c) => c.split(";")[0])
  .join("; ");
step("owner sign-in", signIn.ok, `[${signIn.status}]`);

// 2. Dynamic Client Registration, without a session, as Claude does it.
const registration = await fetch(`${base}/api/auth/oauth2/register`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    client_name: "Postarella smoke test",
    redirect_uris: [redirectUri],
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
  }),
});
const client = (await registration.json()) as { client_id?: string };
const clientId = client.client_id ?? "";
step("DCR register", registration.ok && Boolean(clientId), `[${registration.status}]`);

// 3. Authorize with PKCE. Expect to be sent to the consent page.
const codeVerifier = base64Url(randomBytes(32));
const codeChallenge = base64Url(createHash("sha256").update(codeVerifier).digest());
const authorizeUrl = new URL(`${base}/api/auth/oauth2/authorize`);
authorizeUrl.search = new URLSearchParams({
  response_type: "code",
  client_id: clientId,
  redirect_uri: redirectUri,
  code_challenge: codeChallenge,
  code_challenge_method: "S256",
  state: "smoke",
  scope: "openid offline_access",
  resource,
}).toString();
const authorize = await fetch(authorizeUrl, { headers: { cookie }, redirect: "manual" });
const consentUrl = new URL(await nextLocation(authorize), base);
step("authorize -> consent page", consentUrl.pathname === "/consent", `[${authorize.status}]`);

// 4. The consent page renders the client's name for the owner.
const consentHtml = await (await fetch(consentUrl, { headers: { cookie } })).text();
// Svelte puts HTML comments around the client's name, so take them out before reading it.
const heading =
  /<h1>(.*?)<\/h1>/s.exec(consentHtml.replace(/<!--.*?-->/gs, ""))?.[1] ?? "(no heading)";
step("consent page renders", heading.includes("Postarella smoke test"), heading);

// 5. Approve, sending the signed query the way the consent page does.
const consent = await fetch(`${base}/api/auth/oauth2/consent`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: base, cookie },
  body: JSON.stringify({ accept: true, oauth_query: consentUrl.search.slice(1) }),
});
const callbackUrl = new URL(await nextLocation(consent), base);
const code = callbackUrl.searchParams.get("code") ?? "";
step("consent -> authorization code", consent.ok && Boolean(code), `[${consent.status}]`);

// 6. Exchange the code for tokens.
const tokenResponse = await fetch(`${base}/api/auth/oauth2/token`, {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: codeVerifier,
    resource,
  }),
});
const tokens = (await tokenResponse.json()) as { access_token?: string; refresh_token?: string };
const accessToken = tokens.access_token ?? "";
step(
  "token exchange",
  tokenResponse.ok && Boolean(accessToken),
  `[${tokenResponse.status}] refresh token issued: ${Boolean(tokens.refresh_token)}`,
);

// 7. Call the MCP endpoint with the access token.
async function callMcp(message: object): Promise<{ status: number; text: string }> {
  const response = await fetch(resource, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${accessToken}`,
      "mcp-protocol-version": "2025-11-25",
    },
    body: JSON.stringify(message),
  });
  return { status: response.status, text: await response.text() };
}

const initialize = await callMcp({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "postarella-smoke", version: "0" },
  },
});
step("MCP initialize", initialize.status === 200, `[${initialize.status}]`);

const toolList = await callMcp({ jsonrpc: "2.0", id: 2, method: "tools/list" });
const expectedTools = [
  "list_connections",
  "schedule_post",
  "list_queue",
  "get_post",
  "cancel_post",
  "retry_failed",
];
step(
  "MCP tools/list",
  expectedTools.every((name) => toolList.text.includes(name)),
  `[${toolList.status}]`,
);

const toolCall = await callMcp({
  jsonrpc: "2.0",
  id: 3,
  method: "tools/call",
  params: { name: "list_connections", arguments: {} },
});
step(
  "MCP tools/call list_connections",
  toolCall.text.includes("connections"),
  `[${toolCall.status}]`,
);

// M1 tools. These write nothing: list_queue only reads, and schedule_post to a
// network that is not connected must come back as a readable tool error. (If
// Bluesky is connected on the target, the error names the length limit instead,
// because the text is over 300 characters.)
const queue = await callMcp({
  jsonrpc: "2.0",
  id: 4,
  method: "tools/call",
  params: { name: "list_queue", arguments: {} },
});
step("MCP tools/call list_queue", queue.text.includes("upcoming"), `[${queue.status}]`);

const refused = await callMcp({
  jsonrpc: "2.0",
  id: 5,
  method: "tools/call",
  params: { name: "schedule_post", arguments: { text: "x".repeat(301), networks: ["bluesky"] } },
});
step(
  "MCP schedule_post refuses with a readable error",
  refused.text.includes('"isError":true') &&
    (refused.text.includes("not connected") || refused.text.includes("300 characters")),
  `[${refused.status}]`,
);

const naive = await callMcp({
  jsonrpc: "2.0",
  id: 6,
  method: "tools/call",
  params: {
    name: "schedule_post",
    arguments: { text: "hi", networks: ["bluesky"], scheduled_at: "2026-12-03T18:30:00" },
  },
});
step(
  "MCP schedule_post refuses a time without an offset",
  naive.text.includes("isError") || naive.text.includes('"error"'),
  `[${naive.status}]`,
);

// M2 tools, on a post id that does not exist, so nothing changes.
for (const [id, name] of [
  [7, "cancel_post"],
  [8, "retry_failed"],
] as const) {
  const unknown = await callMcp({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: { name, arguments: { post_id: "no-such-post" } },
  });
  step(
    `MCP ${name} refuses an unknown post`,
    unknown.text.includes('"isError":true') && unknown.text.includes("No post has the id"),
    `[${unknown.status}]`,
  );
}

// M2 dashboard pages render for the signed-in owner.
for (const path of ["/compose", "/connections", "/posts/no-such-post"]) {
  const page = await fetch(`${base}${path}`, { headers: { cookie }, redirect: "manual" });
  step(`page ${path}`, page.status === 200, `[${page.status}]`);
}

// 8. A made-up token must be refused.
const forged = await fetch(resource, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: "Bearer not-a-real-token" },
  body: "{}",
});
step("invalid token rejected", forged.status === 401, `[${forged.status}]`);
