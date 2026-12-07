# R1: Safe outbound fetch and CIMD

Written 2026-12-07 for roadmap item R1. This is research, not a build. Sources were
read on that date and are listed at the end. Code that was read: `@better-auth/cimd`
1.7.30 (latest on npm), `@better-auth/core` 1.7.29 and `@better-auth/mcp` 1.7.29 as
installed, `@cloudflare/workers-types` 5.20261129.1. Local tests ran on the workerd
1.20261123.1 binary that Void 1.12.2 installs, with a throwaway config in a scratch
folder. After the Operator approved it, a throwaway Worker (`r1-fetch-probe`, not
Postarella) ran the same tests in production on 2026-12-07 and was then deleted. The
Operator's decisions are at the end and in `docs/DECISIONS.md`.

## Summary

- **A Worker cannot pin DNS for `fetch`.** `fetch` resolves the name itself and gives
  no way to say "connect to this address". Resolving first (DNS over HTTPS or
  `node:dns`) and then calling `fetch` leaves a gap in which the answer can change.
  `connect()` sockets cannot pin either in production: the probe showed that
  `startTls({ expectedServerHostname })` on a socket opened to an IP address still
  checks the certificate against the IP, so it fails. Sockets to Cloudflare IP ranges
  are blocked as well.
- **In production, `fetch` refuses private addresses by itself.** Cloudflare documents
  this for sockets only, but the probe showed `fetch` refuses every IP address URL
  (error 1003, even public ones like 8.8.8.8) and every name that resolves to a
  loopback, private or link-local address (error 1016). The check happens inside
  Cloudflare at connect time, so a DNS answer that changes between checks does not get
  past it. It is not documented, so code must still treat any non-200 answer as a
  failure, and the result should be checked again if Cloudflare changes its docs.
- **Claude still works with DCR.** MCP 2026-07-28 deprecates DCR, but it stays in the
  spec until at least the first revision on or after 2027-07-28. Claude's docs say
  DCR is supported by default, and Claude only uses CIMD when the server advertises it.
- **CIMD can be made safe on Workers without pinning, by fetching only from origins we
  trust.** Postarella has one owner, and the clients that matter are Claude's. Claude's
  metadata documents live on `https://claude.ai/`. An allowlist turns "fetch any URL a
  stranger names" into "fetch a known document from a known host", and Better Auth has
  a hook for exactly that.
- **`upload_media` cannot use an allowlist, so it gets layered checks** (https only,
  port 443, no IP literals or special-use names, redirects checked hop by hop, a
  timeout, a size cap and a content type check) and relies on Cloudflare's own refusal
  of private addresses, which the probe confirmed. The DNS over HTTPS pre-check from
  the first draft is dropped: production already does that check, and does it better.
  Its caller is already the signed-in owner, which limits the risk.
- **A separate SSRF library for Workers is not worth its own project now.** The
  platform already does the hard part, and what is left is about 80 lines that belong
  in Postarella's service layer.

## Production probe (2026-12-07)

A throwaway Worker named `r1-fetch-probe` was uploaded to the maintainer's account
through the Cloudflare API (compatibility date 2026-12-01, flag
`global_fetch_strictly_public`, the same flag Postarella uses). It answered only with a
random key in the query string. It was called twice, then deleted; the script list no
longer shows it and its workers.dev URL returns 404. The Postarella Worker was not
touched.

`fetch` (with `redirect: "manual"` and a 6 second timeout). Every refusal came back as
an HTTP response from Cloudflare, not as a thrown error:

| Target                                                                                          | Result                                                   |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `http://127.0.0.1/`                                                                             | 403, `error code: 1003`, within 1 ms                     |
| `http://10.0.0.1/`                                                                              | 403, `error code: 1003`                                  |
| `http://169.254.169.254/latest/meta-data/`                                                      | 403, `error code: 1003`                                  |
| `http://[::1]/`, `http://[::ffff:127.0.0.1]/`, `http://0x7f000001/`                             | 403, `error code: 1003`                                  |
| `http://8.8.8.8/`, `https://140.82.112.3/` (public addresses)                                   | 403, `error code: 1003`: every IP address URL is refused |
| `http://localtest.me/` (public name, resolves to 127.0.0.1)                                     | 530, `error code: 1016`                                  |
| `http://10.0.0.1.nip.io/`, `http://169.254.169.254.nip.io/...`, `http://127.0.0.1.nip.io:8080/` | 530, `error code: 1016`                                  |
| `https://claude.ai/oauth/claude-code-client-metadata`                                           | 200, the expected JSON document, 63 ms                   |

`connect()`:

| Target                                                                            | Result                                                                                    |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `127.0.0.1:80`, `10.0.0.1:80`, `169.254.169.254:80`, `[::1]:80`                   | Refused: "proxy request failed, cannot connect to the specified address"                  |
| `localtest.me:80` (resolves to 127.0.0.1)                                         | Refused the same way                                                                      |
| `example.com:80` (Cloudflare address)                                             | Refused the same way                                                                      |
| `claude.ai:443` with TLS, by name                                                 | Socket opens, but the request gets no bytes back and the stream ends                      |
| `160.79.104.10:443` (claude.ai's address) with TLS                                | Same: opens, no bytes                                                                     |
| `github.com:443` with TLS, by name                                                | Works: `HTTP/1.1 200 OK`                                                                  |
| `140.82.112.3:443` (github.com's address), `expectedServerHostname: "github.com"` | Fails: "cert verification failed - IP address mismatch". The expected hostname is ignored |

What this means:

- `fetch` in production refuses private, loopback and link-local destinations whether
  they are given as an address or reached through a name. Because the name is resolved
  and checked inside Cloudflare, there is no gap between our check and the connection.
  This is the guarantee DNS pinning is meant to give, provided by the platform.
- 1003 is Cloudflare's "direct IP access not allowed" error, and 1016 is "origin DNS
  error". Neither page mentions Worker subrequests, so this behaviour is observed, not
  promised.
- The socket route to pinning does not work in production, and sockets cannot reach
  `claude.ai` at all. The local test that suggested otherwise ran on open source
  workerd, which honours `expectedServerHostname`.

## Question 1: what can a Worker's outbound `fetch` reach?

What is documented:

- Outbound TCP sockets (`connect()`) cannot reach Cloudflare IP ranges, `localhost`,
  or private network IPs. The error is `proxy request failed, cannot connect to the
  specified address` (TCP sockets page, Troubleshooting).
- `fetch` to a Cloudflare-owned IP address fails with error 1024 (Workers errors page).
- Without `global_fetch_strictly_public`, a `fetch` to a host in the Worker's own zone
  goes straight to the zone's origin server, "ignoring any Workers mapped to the URL
  and also bypassing Cloudflare security settings". With the flag, it goes through
  Cloudflare's front door like any request from the Internet (compatibility flags
  page). Postarella already sets this flag (DECISIONS 2026-11-01), so a hostile URL
  that points at Postarella's own hostname is just a normal public request.
- Workers VPC exists for reaching private networks, and only through explicit
  bindings to a Cloudflare Tunnel. Cloudflare describes it as preventing SSRF because
  nothing else in the private network is exposed (Workers VPC, VPC Services page).
  Postarella has no VPC binding.

What is not documented: whether `fetch("http://10.0.0.1/")`, `http://127.0.0.1/` or
`http://169.254.169.254/` fail in production, and with what error. I found no page that
says. Searches of the Cloudflare docs for private addresses and `fetch` returned only
the sockets page and Workers VPC. The production probe above answers the question: all
of them are refused.

What the local test showed (workerd 1.20261123.1, default network settings, which allow
only public addresses):

| Test                                                                          | Result                                                                     |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `fetch("http://127.0.0.1:8798/")`                                             | Refused: "connecting to 127.0.0.1:8798 is not allowed"                     |
| `fetch("http://localtest.me:8798/")` (public name that resolves to 127.0.0.1) | Refused the same way, so workerd checks the resolved address, not the name |
| `connect()` to 127.0.0.1 and to 10.255.255.1                                  | Refused: "proxy request failed, cannot connect to the specified address"   |
| Same tests with the network set to allow `private` and `local`                | `fetch` to loopback succeeded                                              |

Open source workerd has an address filter (`network = (allow = ["public"])`) that checks
the address it actually connects to. Production runs Cloudflare's own edge stack, not
this config. The production probe showed the same outcome there, with different error
codes (1003 and 1016 for `fetch`).

What a Worker could still reach in practice: any public host on the Internet, by name,
on any port `fetch` allows, from Cloudflare's egress addresses. A server that trusts every
Cloudflare address (for example an origin locked to Cloudflare's IP list) would accept
the request. Postarella sends no cookies or credentials on these fetches, so the main
abuse is using Postarella as a proxy or a port scanner, and reading back whatever comes
back.

## Question 2: can DNS be resolved and pinned on Workers?

Resolving works three ways:

- `node:dns` under `nodejs_compat`. It calls DNS over HTTPS on 1.1.1.1, every call is
  a subrequest, and everything except `lookupService` is implemented (Workers
  `node:dns` page). Tested locally: `resolve4` and `lookup({ all: true })` both work.
  Postarella's compatibility date (2026-02-24) is before the date when Node
  compatibility turns on by default (2026-08-04), so it would need the flag.
- A plain `fetch` to `https://cloudflare-dns.com/dns-query` with
  `accept: application/dns-json`. No flag, one subrequest per query.
- Not at all for `fetch` itself, which resolves on its own.

Pinning the result:

- **`fetch`: no.** There is no option to give `fetch` an address. `resolveOverride`
  only works when both hosts are inside your own zone (Request page). In production
  every IP address URL is refused with error 1003 (probe), so there is no way to hand
  `fetch` a checked address.
- **`connect()`: locally yes, in production no.** Connect to the checked address with
  `secureTransport: "starttls"`, then call `startTls({ expectedServerHostname: host })`.
  On local workerd this fetched `https://example.com/` from a pinned IP and got
  `HTTP/1.1 200 OK`, and the wrong expected hostname failed. In production the same
  call against github.com's address failed with "IP address mismatch": the expected
  hostname is ignored and the certificate is checked against the IP. Other problems:
  - Sockets to Cloudflare IP ranges are blocked in production. `example.com` resolves
    to Cloudflare addresses (172.66.147.243 and 104.20.23.154) and was refused. Many
    CDNs and hosts sit on Cloudflare.
  - `claude.ai` resolves to 160.79.104.10 and 2607:6bc0::10, which are not in
    Cloudflare's published ranges, but it answers with `Server: cloudflare`. In
    production a socket to it opens but never returns a byte.
  - The docs say to use `fetch` for ports 80 and 443. They do not say sockets on 443 are
    blocked.
  - `expectedServerHostname` is in `@cloudflare/workers-types` but not on the TCP
    sockets docs page.
  - We would have to write an HTTP/1.1 client: request line, headers, chunked decoding,
    `Content-Length`, early close. That is the "clever" code AGENTS.md asks us to avoid.
- **An equivalent guarantee exists but is not documented.** The probe shows production
  `fetch` resolves the name and refuses private answers itself, at connect time. That
  is what pinning is for. Resolving first ourselves adds a subrequest and no safety, so
  the recommendation no longer does it.

## Question 3: what a correct Workers fetcher looks like

### For CIMD

Better Auth's CIMD plugin already does most of the work. Read from
`@better-auth/cimd` 1.7.30:

- It validates the `client_id` URL before any fetch: https only, explicit authority, a
  path, no dot segments, no fragment, no credentials, and not a private or reserved
  host (`validateClientIdUrl`, using `isPublicRoutableHost` from `@better-auth/core`).
- It fetches with a 5 second timeout, `redirect: "manual"`, `Accept: application/json`,
  and rejects anything other than 200 or a valid 304. It requires a JSON content type,
  caps the body at 5 KB, caches by HTTP freshness, and rate limits fetches per origin
  and globally.
- `jwks_uri` must share the `client_id` origin unless `isCrossOriginJwksUriAllowed`
  says otherwise (default: reject).
- It advertises `client_id_metadata_document_supported: true`.
- The network call itself goes through a required option,
  `fetchClientMetadataResource`. The option's docs say the transport "MUST resolve the
  hostname exactly once, reject RFC 6890 special-use addresses, pin the approved
  address for the connection, and refuse redirects", and that this "cannot be
  implemented by wrapping the standard Fetch API". The only shipped transport is
  `@better-auth/cimd/node`, which uses `node:dns`, `node:https` and a custom `lookup`.
  On Workers, `node:https` and the `lookup` hook do not give that guarantee.
- It also has `isMetadataDocumentUrlAllowed(clientIdUrl)`, a check that runs before
  any fetch, meant "for origin allowlists". Its docs say it is "not a substitute for the
  required transport's resolve-once and connection-pinning guarantees".

That last sentence is true for a general server. It stops mattering when the allowlist
is a short, fixed list of hosts we trust, such as `claude.ai`. Pinning protects against
a hostile DNS answer for a name an attacker chose. With an allowlist the attacker no
longer chooses the name, so a hostile answer would need control of `claude.ai`'s DNS,
and then the attacker has bigger options than Postarella.

A correct CIMD setup on Workers, then:

1. `isMetadataDocumentUrlAllowed`: allow only exact origins from a config list,
   starting with `https://claude.ai`. Everything else is rejected before any network
   call.
2. `fetchClientMetadataResource`: a thin wrapper over the global `fetch` that refuses
   anything but `GET` or `HEAD` on an https URL whose origin is in the same list,
   forces `redirect: "manual"`, and passes the abort signal through. This repeats the
   allowlist so the transport is safe even if it is called from somewhere the gate
   does not cover. Better Auth handles timeout, size, content type and redirects
   above it.
3. `metadataProfile: "mcp-2026-07-28"`.
4. Keep DCR switched on as well, for any other client and for older Claude builds.
   Clients that are not on the list fall back to DCR, because Claude uses DCR when CIMD
   fails or is not advertised.

To confirm before building: Claude also needs `"none"` in
`token_endpoint_auth_methods_supported` before it picks CIMD (Claude connector auth
docs). Check the live authorization server metadata for this when the CIMD task starts. Claude Code's
document is at `https://claude.ai/oauth/claude-code-client-metadata` (fetched: 200,
`application/json`, `Cache-Control: public, max-age=300`, `redirect_uris` are the two
loopback forms). I could not find the URL of the claude.ai web client's document in the
docs; it will show up in the first authorize request.

### For `upload_media`

The caller is Claude acting for the signed-in owner, so the risk is a prompt injection
or a mistake that points Claude at a URL it should not fetch. An allowlist does not fit
(media can be anywhere), so use layers:

1. Parse with `new URL`. Require `https:`, port 443 (empty port), no username or
   password.
2. Reject IP literal hosts outright, and reject special-use names (`localhost` and
   `*.localhost`, `.local`, `.internal`, `.home.arpa`, single-label names). Better Auth's
   `classifyHost` already sorts these and is plain JavaScript, so it runs on Workers.
3. Do not resolve DNS ourselves. Production `fetch` refuses names that resolve to
   private, loopback or link-local addresses (530, error 1016) and checks the address
   it actually connects to, so a pre-check would add a subrequest and no safety. (The
   first draft had a DNS over HTTPS check here; the probe made it redundant.)
4. `fetch` with `redirect: "manual"`, no credentials, `AbortSignal.timeout(15_000)`.
   On a 3xx, take `Location`, resolve it against the current URL, and run steps 1 and 2
   again. Allow at most 3 hops. `redirect: "error"` exists from
   compatibility date 2026-12-22 (or the `fetch_redirect_error` flag), but the local
   workerd that Void 1.12.2 installs rejects it, and `manual` lets us re-check each hop.
5. Accept only 200. Cloudflare's refusals arrive as ordinary 403 and 530 responses,
   not as errors, so this check is what turns them into a failure. Check
   `Content-Type` against an allowlist (for M4: `image/jpeg`,
   `image/png`, `image/gif`, `image/webp`), then check the first bytes match that type,
   because the header is chosen by the remote server.
6. Enforce the size cap twice: reject a `Content-Length` above the cap before reading,
   and count bytes while streaming and abort when the count passes the cap. Cloudflare
   enforces no response size limit, and Worker memory is 128 MB.
7. Store in R2 under a server-chosen key. R2 needs a known length for a stream, so
   either pipe through a `FixedLengthStream` when `Content-Length` is present and under
   the cap, or buffer up to the cap (images are small enough).
8. Return a short error to the tool caller, never the remote body (SPEC 12).

M4 limits (Operator, 2026-12-07): 20 MB cap, JPEG, PNG, GIF and WebP only, 15 second
timeout.

The private address protection comes from Cloudflare, observed but not documented.
Write that in a comment next to the fetch, and keep a unit test that a 403 or 530
answer is reported as a refusal.

## Question 4: does Claude still work with DCR under MCP 2026-07-28?

Yes, for now.

- The 2026-07-28 client registration page marks DCR deprecated (PR #2858). Under the
  feature lifecycle policy it stays in the spec for at least twelve months. The
  deprecated features registry lists its earliest removal as "First revision released
  on or after 2027-07-28".
- Clients should try, in order: pre-registered credentials, CIMD if the server
  advertises it, then DCR.
- Claude's connector docs list both `oauth_dcr` and `oauth_cimd` as "Supported by
  default". Claude uses CIMD only when the server metadata has
  `client_id_metadata_document_supported: true` and `"none"` in
  `token_endpoint_auth_methods_supported`, and otherwise falls back to DCR.
- Claude's docs warn that DCR registers a new client on every fresh connection. For one
  owner that is a few rows, but it is one more reason to add CIMD before DCR is removed.

Practical deadline: CIMD should be working before mid 2027. Nothing breaks today.

## Question 5: prior art and licenses

| Project                                 | License                                     | What it does                                                           | Use on Workers                                                                                                                              |
| --------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `@better-auth/cimd` 1.7.30              | MIT                                         | CIMD validation, caching, rate limits; Node transport with DNS pinning | Plugin yes; Node transport no                                                                                                               |
| `@better-auth/core` `utils/host` 1.7.29 | MIT                                         | RFC 6890 host and IP classifier, IPv4-mapped, NAT64 and 6to4 aware     | Yes, already installed, plain JS                                                                                                            |
| `request-filtering-agent` 3.3.1         | MIT                                         | Node `http.Agent` that checks the resolved address at connect time     | No (needs `node:http` agents)                                                                                                               |
| `ssrf-req-filter` 1.1.1                 | MIT                                         | Same idea, older, last release 2024                                    | No                                                                                                                                          |
| `ssrf-guard` 2.2.0                      | MIT                                         | URL checks plus socket pinning on Node                                 | No                                                                                                                                          |
| `got-ssrf` 3.0.0                        | LGPL-3.0                                    | Hooks for the `got` client                                             | No, and the license is copyleft                                                                                                             |
| `ipaddr.js` 2.5.0                       | MIT                                         | IP parsing and range matching                                          | Yes, plain JS, but not needed given Better Auth's classifier                                                                                |
| `private-ip`, `ip`, `netmask`           | MIT                                         | "Is this address private" helpers                                      | Avoid: each has had published bypass CVEs (for example CVE-2020-28360 in `private-ip`, CVE-2021-28918 in `netmask`, CVE-2024-29415 in `ip`) |
| Workers VPC                             | Cloudflare product (beta, free during beta) | Reaching private services through bindings                             | Not relevant; Postarella has no private network                                                                                             |

I found no library that offers an SSRF-safe fetch for Workers. Every pinning library
depends on Node's socket layer.

## Is a small reusable SSRF-safe fetch library for Workers worth its own project?

Not now (Operator agreed, 2026-12-07). Reasons:

- The hard part, refusing private destinations at connect time, is done by Cloudflare
  in production. Pinning through sockets does not work there.
- The useful parts already exist: Better Auth's classifier for addresses, the Fetch
  API for redirects and abort, and `@better-auth/cimd` for CIMD.
- What is left is about 80 lines: the URL and host checks, the manual redirect loop,
  the status and content checks, and the streaming byte cap. That fits in
  `server/services/` and is easy to test.

Revisit if a second KIFF project needs the same code. The KIFF stack template is then a
better home than a new public package.

## Recommendation

Approved by the Operator on 2026-12-07. The production probe did not change either
choice. It removed the DNS over HTTPS pre-check from `upload_media` and ruled out the
socket alternatives.

**CIMD:** add `@better-auth/cimd` with `metadataProfile: "mcp-2026-07-28"`, an origin
allowlist (`isMetadataDocumentUrlAllowed`, starting with `https://claude.ai`), and a
small `fetchClientMetadataResource` over the global `fetch` that repeats the allowlist
and forces `redirect: "manual"`. Keep open DCR on as the fallback until the spec
removes it. This gives Claude CIMD with no general SSRF surface, because Postarella only
ever fetches documents from hosts it already trusts. The allowlist lives in code
(Operator decision). The probe confirmed production `fetch` reaches the Claude Code
document (200 in 63 ms).

Alternatives for CIMD:

| Option                                                                                      | Gain                    | Cost                                                                                                                                        |
| ------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Stay on DCR only (today)                                                                    | No new code             | Deprecated; removal possible from mid 2027; a client row per connection                                                                     |
| CIMD with no allowlist, relying on Cloudflare's refusal of private addresses                | Any client can use CIMD | Breaks Better Auth's stated transport contract; relies on behaviour Cloudflare does not document; little benefit for a one-owner app        |
| CIMD with a `connect()` transport that pins and uses `startTls({ expectedServerHostname })` | None in production      | Does not work: production ignores the expected hostname, and sockets get no answer from `claude.ai`                                         |
| Pre-registered client for Claude                                                            | No fetch at all         | Claude's directory flow needs Anthropic to hold the credentials; not available for custom connectors without the owner entering a client ID |

**`upload_media`:** a service function that applies the layered checks in question 3
(https and port 443 only, no IP literals or special-use names, manual redirects
re-checked for up to 3 hops, a 15 second timeout, only 200 accepted, a JPEG, PNG, GIF
and WebP allowlist with a first-bytes check, and a 20 MB streaming size cap), then
writes to R2 under a server-chosen key. Document in the code that refusing private
addresses is left to Cloudflare, which does it in production (probe, 2026-12-07)
without documenting it.

Alternatives for `upload_media`:

| Option                                                                                 | Gain                      | Cost                                                                             |
| -------------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------- |
| No URL fetch: the owner uploads in the dashboard (Cellar) and Claude passes a media id | No SSRF surface at all    | Claude cannot attach an image it found or made without the owner's help          |
| Base64 file in the tool arguments                                                      | No outbound fetch         | Large tool calls; Claude clients may limit argument size; images only            |
| Hand the URL to Cloudflare Images "upload via URL"                                     | Cloudflare does the fetch | New paid product, not in the stack; still a fetch of a chosen URL, just not ours |
| `connect()` with pinning                                                               | None in production        | Does not work in production (see the probe)                                      |

A reasonable middle ground for M4 is the recommended fetch plus the Cellar upload, so
the owner always has a path that involves no outbound fetch.

## Operator decisions (2026-12-07)

1. Both recommended approaches are approved: CIMD through `@better-auth/cimd` with an
   origin allowlist and a `redirect: "manual"` fetch, DCR kept as the fallback; and the
   layered `upload_media` checks, then R2.
2. The CIMD allowlist lives in code.
3. A throwaway Worker was allowed for the production probe. It ran and was deleted
   (see "Production probe").
4. M4 media limits: 20 MB, JPEG, PNG, GIF and WebP, 15 second timeout. Video for M5
   will need a different path (streaming to R2 in chunks).
5. No separate SSRF library project for now.

## Upstream candidates

For the Operator to report by hand if wanted. Nothing was posted.

- **Better Auth (`@better-auth/cimd`):** no transport for Workers or other runtimes
  without Node sockets, and the docs give no guidance for them. The
  `isMetadataDocumentUrlAllowed` docs say an allowlist is "not a substitute" for
  pinning; a note that a fixed allowlist of trusted origins is an accepted alternative
  on runtimes that cannot pin (the MCP spec allows domain trust policies) would help.
- **Cloudflare docs:** the `fetch` pages do not say that a Worker's `fetch` refuses IP
  address URLs (1003) and names that resolve to private addresses (1016). The probe
  shows it does. The TCP sockets page documents the same for sockets. Documenting it
  would let projects rely on it.
- **Cloudflare (workerd versus production):** `Socket.startTls({ expectedServerHostname })`
  is in `@cloudflare/workers-types` and works in open source workerd, but in
  production a socket opened to an IP address still checks the certificate against the
  IP ("cert verification failed - IP address mismatch"). Either production should
  honour the option or the types should say it is not supported. The option is also
  missing from the TCP sockets page.

## Stack notes

Copied into `docs/STACK_NOTES.md`: the `fetch_redirect_error` gap in the local workerd,
the local network settings caveat, and the production probe results.

## Sources

Cloudflare:

- Compatibility flags, `global_fetch_strictly_public`:
  https://developers.cloudflare.com/workers/configuration/compatibility-flags/
- Fetch: https://developers.cloudflare.com/workers/runtime-apis/fetch/
- Request (redirect modes, `resolveOverride`):
  https://developers.cloudflare.com/workers/runtime-apis/request/
- Changelog, reject redirects (2026-11-28):
  https://developers.cloudflare.com/changelog/post/2026-11-28-fetch-redirect-error/
- TCP sockets: https://developers.cloudflare.com/workers/runtime-apis/tcp-sockets/
- `node:dns`: https://developers.cloudflare.com/workers/runtime-apis/nodejs/dns/
- `node:net`: https://developers.cloudflare.com/workers/runtime-apis/nodejs/net/
- Limits: https://developers.cloudflare.com/workers/platform/limits/
- Errors (1024, 1042): https://developers.cloudflare.com/workers/observability/errors/
- Workers VPC services:
  https://developers.cloudflare.com/workers-vpc/configuration/vpc-services/
- Cloudflare IP ranges: https://www.cloudflare.com/ips/

MCP and OAuth:

- MCP 2026-07-28 client registration:
  https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration
- MCP 2026-07-28 security considerations:
  https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations
- MCP deprecated features registry:
  https://modelcontextprotocol.io/specification/2026-07-28/deprecated
- OAuth Client ID Metadata Document draft:
  https://datatracker.ietf.org/doc/draft-ietf-oauth-client-id-metadata-document/

Claude:

- Connector authentication (DCR, CIMD):
  https://claude.com/docs/connectors/building/authentication
- Lazy authentication (CIMD example):
  https://claude.com/docs/connectors/building/lazy-authentication
- Claude Code metadata document: https://claude.ai/oauth/claude-code-client-metadata

Code and packages:

- `@better-auth/cimd` 1.7.30 (`dist/index.mjs`, `dist/node.mjs`):
  https://www.npmjs.com/package/@better-auth/cimd
- `@better-auth/core` `utils/host` and `@better-auth/mcp` 1.7.29, as installed
- `@cloudflare/workers-types` 5.20261129.1 (`TlsOptions`), as installed
- `request-filtering-agent`: https://github.com/azu/request-filtering-agent
- `ssrf-req-filter`: https://github.com/y-mehta/ssrf-req-filter
- `ipaddr.js`: https://github.com/whitequark/ipaddr.js
