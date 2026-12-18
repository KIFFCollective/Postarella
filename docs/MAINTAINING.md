# Maintaining the maintainer's deployment

This page is for the person who runs the main Postarella deployment. If you only run your
own copy, the README's "Deploy" section is all you need, and you can skip this page.

## Deploying

Use `pnpm run deploy`, not plain `void deploy`. It first copies production secrets from
Infisical (project and folder named in `package.json`, under `secrets`) to the Worker, then
runs `void deploy`. A plain `void deploy` after adding a secret would leave the Worker
without it.

`pnpm run deploy` skips the secrets step on a machine with no Infisical credentials, so on
your own copy it behaves like `pnpm exec void deploy`.

A deploy can also apply database migrations. Review and commit each migration first.

## Secrets

- Production values live in Infisical under `prod:/postarella`. Make one with
  `pnpm run secrets gen NAME`, declare it in `env.ts`, then run `pnpm run deploy`.
- Development values go in `env/.env.schema` as `cache(randomHex(32, bytes=true))`.
- Never generate a replacement for a production value that already exists.
- `docs/TECH_STACK.md` (section 8.8) and the `newsecret` skill have the details.

## void.lock.json

`void.lock.json` records the Cloudflare account and resource IDs. It is not in Git. A new
checkout or worktree has none, so copy it from the main checkout before deploying. See
"Deploying the existing project" in `docs/release-0.1.0.md`.

## Custom hostname

`void.config.ts` names the maintainer's hostname in `cloudflare.routes`. Before linking X
from a new address, add `https://<hostname>/api/auth/callback/twitter` to the X app's
callback URLs.

## Checks on the deployed site

- `POSTARELLA_EMAIL=... POSTARELLA_PASSWORD=... pnpm run smoke:mcp https://<your-url>`
  runs the whole OAuth and MCP flow. Each run registers one extra OAuth client.
- `BLUESKY_SMOKE_IDENTIFIER=... BLUESKY_SMOKE_APP_PASSWORD=... node scripts/smoke-bluesky.ts`
  publishes one real post to a throwaway Bluesky account and prints its link, so you can
  check that the link in the text is clickable. It needs a real app password, so it never
  runs in CI.
- Releases: see `docs/release-0.1.0.md` for the checklist.
