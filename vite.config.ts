// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from "vite-plus";
import { voidPlugin } from "void";
import { voidSvelte } from "@void/svelte/plugin";

export default defineConfig({
  plugins: [voidPlugin(), voidSvelte()],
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
