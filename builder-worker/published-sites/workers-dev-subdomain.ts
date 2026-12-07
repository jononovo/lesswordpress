import {
  CloudflareApiError,
  cloudflareAccountApiPath,
  requestCloudflareApi,
  type CloudflareAccountCredentials,
} from "../../site-publisher/cloudflare-api-request";

/** Cloudflare's answer when the account hasn't picked a workers.dev subdomain yet. */
const NO_WORKERS_DEV_SUBDOMAIN_ERROR_CODE = 10007;

/**
 * The account's workers.dev subdomain (`owner` in `owner.workers.dev`),
 * under which every published site has a free address. Null while the
 * account has none, and when Cloudflare can't be asked: the builder only
 * links to the address, so its screens don't wait on it.
 */
export async function findWorkersDevSubdomain(credentials: CloudflareAccountCredentials): Promise<string | null> {
  try {
    const { subdomain } = await requestCloudflareApi<{ subdomain: string }>(
      credentials,
      cloudflareAccountApiPath(credentials, "/workers/subdomain"),
      { method: "GET" },
    );
    return subdomain;
  } catch (lookupError) {
    const accountHasNoSubdomain =
      lookupError instanceof CloudflareApiError && lookupError.cloudflareErrorCodes.includes(NO_WORKERS_DEV_SUBDOMAIN_ERROR_CODE);
    if (!accountHasNoSubdomain) console.error(lookupError);
    return null;
  }
}
