import { spawnSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { buildStaticSiteFiles } from "../site-renderer/build-static-site-files";
import { openSiteToRender, siteDisplayName, siteId } from "../site-renderer/site-config";
import {
  PUBLISHED_SITE_FILE_SETTINGS,
  PUBLISHED_SITE_WORKER_WRANGLER_CONFIG,
} from "../site-publisher/published-site-worker-config";
import { openDiskSiteFolder } from "./disk-site-folder";

/** Local sites and their D1 data live under .wrangler/, which git ignores. */
const LOCAL_SITES_FOLDER = ".wrangler/lesswordpress-local-sites";
const LOCAL_CLOUDFLARE_STATE_FOLDER = ".wrangler/state";

/**
 * `serve`: builds a site folder and runs it with `wrangler dev` the way it
 * runs once published (same file settings, same form script, a local D1),
 * so pages, redirects and forms can be checked before publishing. Forms
 * show the spam check when .env has the Turnstile keys.
 */
export async function serveSiteFolderLocally(siteFolderPath: string, localPort: number): Promise<void> {
  const siteFolder = openDiskSiteFolder(siteFolderPath);
  const site = await openSiteToRender(siteFolder);
  const localSiteFolder = resolve(LOCAL_SITES_FOLDER, siteId(site) || "site");
  await rm(localSiteFolder, { recursive: true, force: true });
  const staticSiteFiles = await buildStaticSiteFiles(siteFolder, {
    turnstileSiteKey: process.env.LESSWORDPRESS_TURNSTILE_SITE_KEY || undefined,
  });
  for (const [sitePath, fileContent] of staticSiteFiles) {
    await mkdir(dirname(join(localSiteFolder, sitePath)), { recursive: true });
    await writeFile(join(localSiteFolder, sitePath), fileContent);
  }

  const localWranglerConfigPath = `${localSiteFolder}.wrangler.json`;
  await writeFile(
    localWranglerConfigPath,
    JSON.stringify({
      ...PUBLISHED_SITE_WORKER_WRANGLER_CONFIG,
      main: resolve("published-site-worker", PUBLISHED_SITE_WORKER_WRANGLER_CONFIG.main),
      assets: { directory: localSiteFolder, ...PUBLISHED_SITE_FILE_SETTINGS },
      d1_databases: PUBLISHED_SITE_WORKER_WRANGLER_CONFIG.d1_databases.map((d1Database) => ({
        ...d1Database,
        migrations_dir: resolve("published-site-worker", d1Database.migrations_dir),
      })),
      vars: {
        ...PUBLISHED_SITE_WORKER_WRANGLER_CONFIG.vars,
        SITE_ID: siteId(site),
        SITE_DISPLAY_NAME: siteDisplayName(site) || siteId(site),
        TURNSTILE_SECRET_KEY: process.env.LESSWORDPRESS_TURNSTILE_SECRET_KEY ?? "",
      },
    }),
  );

  const localStateArguments = ["--config", localWranglerConfigPath, "--persist-to", LOCAL_CLOUDFLARE_STATE_FOLDER];
  const databaseName = PUBLISHED_SITE_WORKER_WRANGLER_CONFIG.d1_databases[0]?.database_name ?? "lesswordpress";
  runWrangler(["d1", "migrations", "apply", databaseName, "--local", ...localStateArguments]);
  runWrangler(["dev", "--port", String(localPort), ...localStateArguments]);
}

function runWrangler(wranglerArguments: string[]): void {
  const wranglerRun = spawnSync("npx", ["wrangler", ...wranglerArguments], { stdio: "inherit" });
  if (wranglerRun.status !== 0) throw new Error(`wrangler ${wranglerArguments[0]} failed`);
}
