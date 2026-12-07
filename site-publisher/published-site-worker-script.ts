import {
  CloudflareApiError,
  cloudflareAccountApiPath,
  requestCloudflareApi,
  type CloudflareAccountCredentials,
} from "./cloudflare-api-request";

const WORKERS_SCRIPT_NOT_FOUND_ERROR_CODE = 10007;

/** Cloudflare's answer about a site's Worker before the site's first publish, which creates it. */
export function isWorkerScriptNotFound(apiError: unknown): boolean {
  return (
    apiError instanceof CloudflareApiError &&
    (apiError.httpStatus === 404 || apiError.cloudflareErrorCodes.includes(WORKERS_SCRIPT_NOT_FOUND_ERROR_CODE))
  );
}

/** Has the site been published, so its Worker exists? */
export async function publishedSiteWorkerExists(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
): Promise<boolean> {
  try {
    await requestCloudflareApi(credentials, cloudflareAccountApiPath(credentials, `/workers/workers/${publishedSiteWorkerName}`), {
      method: "GET",
    });
    return true;
  } catch (lookupError) {
    if (isWorkerScriptNotFound(lookupError)) return false;
    throw lookupError;
  }
}

/** Takes the site offline: deletes its Worker with every version. A site that was never published has none. */
export async function deletePublishedSiteWorker(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
): Promise<void> {
  try {
    await requestCloudflareApi(
      credentials,
      cloudflareAccountApiPath(credentials, `/workers/scripts/${publishedSiteWorkerName}?force=true`),
      { method: "DELETE" },
    );
  } catch (deleteError) {
    if (!isWorkerScriptNotFound(deleteError)) throw deleteError;
  }
}
