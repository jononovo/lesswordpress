import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", "dist/**"],
    // Vitest empties stylesheets it isn't told to load, and the shared site stylesheets are site content the tests compare.
    css: { include: [/\/site-renderer\/site-assets\/.+\.css/] },
  },
});
