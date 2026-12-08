import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "builder-app",
  plugins: [
    react(),
    tailwindcss(),
    cloudflare({
      configPath: "../wrangler.jsonc",
      // Local D1 and R2 in .wrangler/state, where `wrangler ... --local` commands find them.
      persistState: { path: "../.wrangler/state" },
      // Runs without a Cloudflare account. Workers AI only runs remotely, so
      // locally Stitch answers only with ANTHROPIC_API_KEY in .dev.vars.
      remoteBindings: false,
    }),
  ],
  build: { outDir: "../dist", emptyOutDir: true },
});
