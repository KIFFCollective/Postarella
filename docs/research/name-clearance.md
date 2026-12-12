# Name clearance: "Postarella"

Date checked: 2026-12-11. Checked by an agent using public lookups only. Nothing was registered, bought, posted or signed up for.

This is a practical check, not legal advice. It covers the roadmap item "Name clearance check (GitHub, npm, domains)" in `docs/roadmap/v1.md`. That item is left unticked: the Operator decides.

## Summary

| Source                                     | Result                                             | Risk               |
| ------------------------------------------ | -------------------------------------------------- | ------------------ |
| GitHub (repos, users, orgs)                | No public match for the name                       | clear              |
| npm (package and scope)                    | `postarella` and `@postarella/*` not found         | clear              |
| PyPI                                       | `postarella` not found                             | clear              |
| Domains (.com .app .dev .org .net)         | All five return "not found" from the registry RDAP | clear              |
| Trademark databases (USPTO, EUIPO, UK IPO) | Could not be searched from an automated client     | not checked        |
| Web search for look-alikes                 | No exact match; only loosely similar names         | clear, with a note |

Overall: no conflict found in anything that could be checked. The trademark databases are the gap, and the Operator should search them by hand before the first public release.

## GitHub

Queried the public GitHub API without logging in.

| Query                                                     | Result    |
| --------------------------------------------------------- | --------- |
| Repository search for `postarella` (name and description) | 0 results |
| `GET /users/postarella`                                   | 404       |
| `GET /orgs/postarella`                                    | 404       |
| User search `postarella in:login`                         | 0 results |

Notes:

- A 404 on `/users/postarella` means the account name is free, because users and organisations share one namespace. A name can still be held by a suspended or reserved account, which this check cannot see.
- Code search needs a login, so mentions inside other people's code were not searched.
- `KIFFCollective/Postarella` returns 404 without a login, so it is private at the time of checking. The repository will need to be made public for the release.

Risk: clear.

## npm

Queried `registry.npmjs.org`.

| Name                                         | Result         |
| -------------------------------------------- | -------------- |
| `postarella`                                 | 404, not found |
| `@postarella/core` (used to probe the scope) | 404, not found |

The registry cannot say whether the `@postarella` scope itself is free. The npmjs.com organisation page sits behind a bot challenge, so the scope was not confirmed. A scope can only be claimed by creating an npm organisation, which was not done.

Risk: clear for the package name. The scope is unconfirmed.

## PyPI

`https://pypi.org/pypi/postarella/json` returns 404. The name is free.

Risk: clear.

## Domains

Queried the registry RDAP services directly (Verisign for .com and .net, Google Registry for .app and .dev, Public Interest Registry for .org). A 404 "not found" from the registry means no registration exists. Whois was not used.

| Domain         | Registry answer | Reading      |
| -------------- | --------------- | ------------ |
| postarella.com | 404 not found   | unregistered |
| postarella.app | 404 not found   | unregistered |
| postarella.dev | 404 not found   | unregistered |
| postarella.org | 404 not found   | unregistered |
| postarella.net | 404 not found   | unregistered |

Caveats: "not found" does not rule out a registry reservation or a premium price. A registrar search at purchase time is the only way to see the price. Nothing was registered.

Risk: clear. The domains are free today, so the Operator may want to register at least .com and .org soon, since that is the only step that locks the name in.

## Trademarks

| Register                   | Outcome                                                                                                                |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| USPTO (tmsearch.uspto.gov) | The search page loads but is a script driven app. It cannot be queried from a plain HTTP client. Not checked directly. |
| EUIPO / TMview             | Connection failed from this environment. Not checked.                                                                  |
| UK IPO                     | Connection failed from this environment. Not checked.                                                                  |

What was done instead: web searches for "Postarella" with trademark, software and brand terms. They returned no filing, owner or product with that exact word. Trademark aggregator pages (Justia and similar) showed nothing for it. This is weak evidence only, because those sites index a fraction of filings and search engines do not index the official registers.

Closest marks seen in passing, none of them close enough to worry about:

- POSTA, USPTO serial 98181364, owner Veezla, Inc., transactional and marketing messaging software. One word shorter and a different ending.
- Postobello, Inc., paints and rugs. Different goods.

Risk: not checked. Search the word by hand in software and online service classes (US classes 9, 42; Nice classes 9, 35, 38, 42) in these three registers, plus WIPO Global Brand Database, before announcing the name.

## Look-alikes on the web

Plain web searches for "Postarella", and for "Postarela" and "Postarello" as near spellings, found no product, company or social tool with the same name.

Names seen that are loosely similar. All are different words, and a user is unlikely to confuse them with this project:

| Name                 | What it is                                            |
| -------------------- | ----------------------------------------------------- |
| Postello             | US marketing and outbound sales company (postello.ai) |
| Postora              | iOS app that writes posts and captions                |
| Postlia              | Social media scheduler                                |
| PostScheduler        | Social media scheduler                                |
| Poster.ly / Posterly | Social posting and poster apps                        |
| Postino              | iPhone app that sends postcards                       |

The word looks like an Italian style coinage ("post" plus "mozzarella"), and "Postal" and "Postino" are real Italian words, so search engines drift to them. The scheduler market has many "Post-" names, so the name is not unique in feel, but it is unique as a word.

Risk: clear, with the note that the "Post-" prefix is crowded.

## What could not be checked

- USPTO, EUIPO and UK IPO registers (see above). WIPO and other national registers were not tried.
- The `@postarella` npm scope and any suspended or reserved GitHub names.
- Social handles (Bluesky, Mastodon, X, Instagram and so on), which need accounts to check reliably.
- Registrar prices and premium status for the domains.
- Search engines may be missing recent or small projects. The search tool used is US only.

## Recommendation

Keep the name "Postarella". Nothing that could be checked conflicts with it, and the package names and all five domains are free.

Before the first public release:

1. Search the three trademark registers by hand and record the result here.
2. Decide whether to register postarella.com and postarella.org now, and whether to create the npm organisation if a scope is wanted.
3. If a trademark search turns up a conflict, the nearest alternatives with the same feel are not pre-checked here. Any replacement would need this same check run again.

## Sources

- GitHub REST API: https://api.github.com/search/repositories?q=postarella
- npm registry: https://registry.npmjs.org/postarella
- PyPI: https://pypi.org/pypi/postarella/json
- Verisign RDAP: https://rdap.verisign.com/com/v1/domain/postarella.com
- Google Registry RDAP: https://pubapi.registry.google/rdap/domain/postarella.app
- Public Interest Registry RDAP: https://rdap.publicinterestregistry.org/rdap/domain/postarella.org
- USPTO trademark search: https://tmsearch.uspto.gov/
- EUIPO TMview: https://www.tmdn.org/tmview/
- UK IPO: https://www.search-trademark.service.gov.uk/
