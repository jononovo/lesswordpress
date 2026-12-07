import { defineConfig } from "vite";

// Builds the CLI for Node, after the published-site Worker's script
// (published-site-worker/vite.config.ts), which it uploads with each site.
export default defineConfig({
  build: {
    ssr: "cli/lesswordpress-cli.ts",
    outDir: "dist/cli",
    emptyOutDir: true,
    target: "node22",
    rollupOptions: { output: { entryFileNames: "lesswordpress-cli.js" } },
  },
});
