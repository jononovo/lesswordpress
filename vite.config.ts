import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "builder-app",
  plugins: [
    react(),
    cloudflare({
      configPath: "../wrangler.jsonc",
      // Local D1 and R2 in .wrangler/state, where `wrangler ... --local` commands find them.
      persistState: { path: "../.wrangler/state" },
      // Built alongside the builder so Publish can upload it with every site.
      auxiliaryWorkers: [{ configPath: "../published-site-worker/wrangler.jsonc" }],
    }),
  ],
  build: { outDir: "../dist", emptyOutDir: true },
});
