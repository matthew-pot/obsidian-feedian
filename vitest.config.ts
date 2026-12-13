import { defineConfig } from "vitest/config";
import { fileURLToPath } from "url";

export default defineConfig({
  define: { __FEEDIAN_DEV__: "false" },
  test: { include: ["tests/**/*.test.ts"] },
  resolve: { alias: { obsidian: fileURLToPath(new URL("./tests/mocks/obsidian.ts", import.meta.url)) } },
});
