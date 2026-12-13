// Obsidian のコミュニティレビューと同じ規則（eslint-plugin-obsidianmd の recommended）を手元で当てる。
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores(["node_modules", "dist", "main.js", "coverage"]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["eslint.config.mjs", "esbuild.config.mjs", "vitest.config.ts", "scripts/*.mjs", "scripts/catalog/*.mjs"],
        },
      },
    },
  },
  {
    // カタログの確認は Node で動くスクリプトなので fetch を使う
    files: ["scripts/**/*.mjs"],
    rules: { "no-restricted-globals": "off" },
  },
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/no-floating-promises": "error",
    },
  },
]);
