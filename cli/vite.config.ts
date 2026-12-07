import { defineConfig } from "vite";

// Builds the CLI for Node after the main build, which it takes the
// published-site Worker's script from.
export default defineConfig({
  build: {
    ssr: "cli/lesswordpress-cli.ts",
    outDir: "dist/cli",
    emptyOutDir: true,
    target: "node22",
    rollupOptions: { output: { entryFileNames: "lesswordpress-cli.js" } },
  },
});
