// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from "void/config";
import { themeInitScript } from "@kiffcollective/ui/theme";

export default defineConfig({
  worker: {
    compatibility_date: "2026-02-24",
    // The MCP route verifies access tokens by fetching this Worker's own JWKS URL.
    // Without this flag, Cloudflare routes a Worker's fetch to its own workers.dev
    // hostname to the (non-existent) origin and it returns 404. With it, the fetch
    // goes through the public front door and reaches this Worker. See DECISIONS.md.
    compatibility_flags: ["global_fetch_strictly_public"],
  },
  // State the live traffic settings so deploys and `void secret put` agree (TECH_STACK
  // trap 9.22). Change them here, never in the dashboard.
  cloudflare: {
    // The maintainer's Cloudflare account. Deploying your own copy? Use your own account ID,
    // and delete void.lock.json (README, "Deploy").
    account_id: "2410c4a296b515d5b4d9084926ecc4f2",
    workers_dev: true,
    // Off so `void deploy` checks a new version on the workers.dev address, using a
    // version override. Preview URLs answer 500 for this Worker (DECISIONS.md).
    preview_urls: false,
    // The maintainer's public hostname, on a zone in their Cloudflare account. Deploying
    // your own copy? Use a hostname on your own zone, or make this `routes: []` to use the
    // workers.dev address only (README, "Deploy").
    routes: [{ pattern: "postarella.kiff.website", custom_domain: true }],
  },
  head: {
    // Screen readers pick their pronunciation from the page language.
    htmlAttrs: { lang: "en" },
    meta: [
      // The kit's narrow-screen layout needs this.
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      // Both themes are supported, so the browser does not flash white in dark mode.
      { name: "color-scheme", content: "light dark" },
    ],
    // Applies a saved theme before first paint, so there is no flash.
    script: [{ innerHTML: themeInitScript }],
  },
});
