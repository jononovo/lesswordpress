import publishedSiteWorkerWranglerConfigText from "../published-site-worker/wrangler.jsonc?raw";

/** How a published site serves its files: visits are plain files, and only `/api/*` runs the script. */
export const PUBLISHED_SITE_FILE_SETTINGS = {
  not_found_handling: "404-page",
  html_handling: "auto-trailing-slash",
  run_worker_first: ["/api/*"],
};

export interface PublishedSiteWorkerWranglerConfig {
  name: string;
  main: string;
  compatibility_date: string;
  d1_databases: { binding: string; database_name: string; migrations_dir: string }[];
  send_email: { name: string }[];
  vars: Record<string, string>;
}

/**
 * `published-site-worker/wrangler.jsonc`, which holds the script's
 * compatibility date and the bindings it reads. Its comments must be whole
 * lines.
 */
export const PUBLISHED_SITE_WORKER_WRANGLER_CONFIG: PublishedSiteWorkerWranglerConfig = JSON.parse(
  publishedSiteWorkerWranglerConfigText.replace(/^\s*\/\/.*$/gm, ""),
);
