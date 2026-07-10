import prettier from "eslint-config-prettier";
import js from "@eslint/js";
import { includeIgnoreFile } from "@eslint/compat";
import svelte from "eslint-plugin-svelte";
import globals from "globals";
import { fileURLToPath } from "node:url";
const gitignorePath = fileURLToPath(new URL("./.gitignore", import.meta.url));

/** @type {import('eslint').Linter.Config[]} */
export default [
  includeIgnoreFile(gitignorePath),
  js.configs.recommended,
  ...svelte.configs["flat/recommended"],
  prettier,
  ...svelte.configs["flat/prettier"],
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      // Every {@html} in this app renders ENGINE-GENERATED markup — the shape
      // engine's contract SVG, the accessory registry's authored SVG strings,
      // or JSON.stringify'd literals. User input never reaches an {@html}
      // (the pet codec sanitizes URL configs down to clamped numbers +
      // whitelisted names before any markup is built). Keep it off rather
      // than sprinkling per-site disables.
      "svelte/no-at-html-tags": "off",
    },
  },
];
