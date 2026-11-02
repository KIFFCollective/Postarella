import { defineConfig } from "vite-plus";
import { voidPlugin } from "void";
import { voidSvelte } from "@void/svelte/plugin";

// Unit tests exercise plain functions and do not need the Void app. Loading the Void
// plugins under Vitest starts a second dev server and fails, so skip them there.
const isUnitTest = process.env.VITEST === "true";

export default defineConfig({
  plugins: isUnitTest ? [] : [voidPlugin(), voidSvelte()],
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
