// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from "vite-plus";
import { voidPlugin } from "void";
import { voidSvelte } from "@void/svelte/plugin";

export default defineConfig({
  plugins: [voidPlugin(), voidSvelte()],
  // `vp dev` only: the UI kit ships .svelte and .ts source and, installed from git, sits in
  // node_modules, where Vite's dependency pre-bundling breaks on it. Without the client
  // line pages do not hydrate (504 "Outdated Optimize Dep"). Without the Worker line pages
  // return 500; the kit's Svelte dependencies are listed there too, or Svelte loads twice.
  environments: {
    client: { optimizeDeps: { exclude: ["@kiffcollective/ui"] } },
    void_worker: { optimizeDeps: { exclude: ["@kiffcollective/ui", "bits-ui", "@lucide/svelte"] } },
  },
  // Leave legal text, files managed by pancakes, and generated files exactly as they are.
  fmt: {
    ignorePatterns: [
      "LICENSE.md",
      "AGENTS.md",
      "docs/TECH_STACK.md",
      ".agents/**",
      ".claude/**",
      "db/migrations/**",
      "dist/**",
    ],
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
