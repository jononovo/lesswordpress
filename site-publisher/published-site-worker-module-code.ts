import publishedSiteWorkerModuleCode from "../dist/lesswordpress_published_site/index.js?raw";

/**
 * The script every published site runs, as `npm run build-published-site-worker`
 * builds it. The builder Worker and the CLI both upload it with each site.
 */
export const PUBLISHED_SITE_WORKER_MODULE_CODE: string = publishedSiteWorkerModuleCode;
