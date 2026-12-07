import type { CloudflareAccountCredentials } from "../site-publisher/cloudflare-api-request";

/**
 * The install's Cloudflare account, which the builder publishes sites to,
 * attaches their domains on and keeps the Access policy of. Null while
 * CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN isn't set, as in local
 * development.
 */
export function findCloudflareAccountCredentials(builderWorkerEnv: BuilderWorkerEnv): CloudflareAccountCredentials | null {
  if (!builderWorkerEnv.CLOUDFLARE_ACCOUNT_ID || !builderWorkerEnv.CLOUDFLARE_API_TOKEN) return null;
  return {
    cloudflareAccountId: builderWorkerEnv.CLOUDFLARE_ACCOUNT_ID,
    cloudflareApiToken: builderWorkerEnv.CLOUDFLARE_API_TOKEN,
  };
}
