import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// Builds the script every published site runs into dist/lesswordpress_published_site/,
// before the builder and the CLI are built: both upload it with each site
// (site-publisher/published-site-worker-module-code.ts).
export default defineConfig({
  plugins: [cloudflare({ configPath: "published-site-worker/wrangler.jsonc" })],
  build: { outDir: "dist", emptyOutDir: true },
});
