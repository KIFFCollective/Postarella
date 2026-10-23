import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite-plus";
import { voidPlugin } from "void";
import { voidSvelte } from "@void/svelte/plugin";

// Unit tests exercise plain functions and do not need the Void app. Loading the Void
// plugins under Vitest starts a second dev server and fails, so skip them there.
const isUnitTest = process.env.VITEST === "true";

/**
 * WORKAROUND for Void 1.2.1 in dev: Void aliases "better-auth/client" with a prefix
 * alias, so "better-auth/client/plugins" (imported by @better-auth/oauth-provider's
 * client) becomes ".../client/index.mjs/plugins", which does not exist.
 *
 * This adds an exact-match alias. It has to come from a plugin listed after Void's:
 * Vite puts aliases from later plugins first, and the first matching alias wins.
 * Remove once Void matches its alias exactly.
 * Upstream: https://github.com/voidzero-dev/void/issues/565 (open as of 2026-10-23;
 * the issue suggests this same workaround).
 */
function betterAuthClientPluginsAlias(): Plugin {
  return {
    name: "postarella:better-auth-client-plugins-alias",
    config: () => ({
      resolve: {
        alias: [
          {
            find: /^better-auth\/client\/plugins$/,
            replacement: fileURLToPath(import.meta.resolve("better-auth/client/plugins")),
          },
        ],
      },
    }),
  };
}

export default defineConfig({
  plugins: isUnitTest ? [] : [voidPlugin(), voidSvelte(), betterAuthClientPluginsAlias()],
  // Leave legal text and generated files exactly as they are.
  fmt: {
    ignorePatterns: ["LICENSE.md", "AGENTS.md", "db/migrations/**", "dist/**"],
  },
  // `vp check` type-checks .ts files only when both options are on (Vite+ docs).
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
  },
});
