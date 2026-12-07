import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "builder-app",
  plugins: [
    react(),
    cloudflare({
      configPath: "../wrangler.jsonc",
      // Built alongside the builder so Publish can upload it with every site.
      auxiliaryWorkers: [{ configPath: "../published-site-worker/wrangler.jsonc" }],
    }),
  ],
  build: { outDir: "../dist", emptyOutDir: true },
});
