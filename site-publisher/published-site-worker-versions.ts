import {
  CloudflareApiError,
  cloudflareAccountApiPath,
  requestCloudflareApi,
  type CloudflareAccountCredentials,
} from "./cloudflare-api-request";

export type PublishedSiteWorkerBinding =
  | { type: "d1"; name: string; database_id: string }
  | { type: "plain_text"; name: string; text: string }
  | { type: "secret_text"; name: string; text: string }
  | { type: "send_email"; name: string };

export interface PublishedSiteWorkerVersionUpload {
  publishedSiteWorkerName: string;
  publishedSiteWorkerModuleCode: string;
  compatibilityDate: string;
  assetsCompletionToken: string;
  /** Contents of the site's `_redirects` file, which Cloudflare takes as a setting, not a file. */
  redirectsFileContent: string | undefined;
  bindings: PublishedSiteWorkerBinding[];
  versionMessage: string;
}

const PUBLISHED_SITE_WORKER_MODULE_NAME = "published-site-worker.js";
const WORKERS_SCRIPT_NOT_FOUND_ERROR_CODE = 10007;

/** Visits are plain files; only form posts under /api run the script. */
const PUBLISHED_SITE_FILE_SETTINGS = {
  not_found_handling: "404-page",
  html_handling: "auto-trailing-slash",
  run_worker_first: ["/api/*"],
};

/**
 * Uploads a new version of a site's Worker without making it live. A site's
 * first publish creates its Worker instead, which makes that version live.
 */
export async function uploadPublishedSiteWorkerVersion(
  credentials: CloudflareAccountCredentials,
  versionUpload: PublishedSiteWorkerVersionUpload,
): Promise<{ versionId: string; isLive: boolean }> {
  const workerScriptApiPath = cloudflareAccountApiPath(
    credentials,
    `/workers/scripts/${versionUpload.publishedSiteWorkerName}`,
  );
  try {
    const uploadedVersion = await requestCloudflareApi<{ id: string }>(credentials, `${workerScriptApiPath}/versions`, {
      method: "POST",
      formBody: createPublishedSiteWorkerUploadForm(versionUpload),
    });
    return { versionId: uploadedVersion.id, isLive: false };
  } catch (versionUploadError) {
    if (!isWorkerScriptNotFound(versionUploadError)) throw versionUploadError;
  }

  await requestCloudflareApi(credentials, workerScriptApiPath, {
    method: "PUT",
    formBody: createPublishedSiteWorkerUploadForm(versionUpload),
  });
  const { deployments } = await requestCloudflareApi<{ deployments: { versions: { version_id: string }[] }[] }>(
    credentials,
    `${workerScriptApiPath}/deployments`,
    { method: "GET" },
  );
  const liveVersionId = deployments[0]?.versions[0]?.version_id;
  if (!liveVersionId) {
    throw new Error(`Cloudflare created ${versionUpload.publishedSiteWorkerName} but lists no live version`);
  }
  return { versionId: liveVersionId, isLive: true };
}

/** Sends all of a site's visits to one version: publishing a draft, or going back to an older version. */
export async function deployPublishedSiteWorkerVersion(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
  versionId: string,
  deploymentMessage: string,
): Promise<void> {
  await requestCloudflareApi(
    credentials,
    cloudflareAccountApiPath(credentials, `/workers/scripts/${publishedSiteWorkerName}/deployments`),
    {
      method: "POST",
      jsonBody: {
        strategy: "percentage",
        versions: [{ version_id: versionId, percentage: 100 }],
        annotations: { "workers/message": deploymentMessage },
      },
    },
  );
}

/**
 * Turns on the site's workers.dev address and its version preview links, and
 * returns the preview link suffix, or undefined when the account has no
 * workers.dev subdomain yet.
 */
export async function enablePublishedSitePreviewLinks(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
): Promise<string | undefined> {
  await requestCloudflareApi(
    credentials,
    cloudflareAccountApiPath(credentials, `/workers/scripts/${publishedSiteWorkerName}/subdomain`),
    {
      method: "POST",
      jsonBody: { enabled: true, previews_enabled: true },
      extraHeaders: { "Cloudflare-Workers-Script-Api-Date": "2025-08-01" },
    },
  );
  const publishedSiteWorker = await requestCloudflareApi<{ subdomain?: { preview_url_suffix?: string } }>(
    credentials,
    cloudflareAccountApiPath(credentials, `/workers/workers/${publishedSiteWorkerName}`),
    { method: "GET" },
  );
  return publishedSiteWorker.subdomain?.preview_url_suffix;
}

export function publishedSiteVersionPreviewLink(versionId: string, previewLinkSuffix: string): string {
  return `https://${versionId.slice(0, 8)}${previewLinkSuffix}`;
}

function createPublishedSiteWorkerUploadForm(versionUpload: PublishedSiteWorkerVersionUpload): FormData {
  const uploadForm = new FormData();
  uploadForm.append(
    "metadata",
    new Blob(
      [
        JSON.stringify({
          main_module: PUBLISHED_SITE_WORKER_MODULE_NAME,
          compatibility_date: versionUpload.compatibilityDate,
          bindings: versionUpload.bindings,
          assets: {
            jwt: versionUpload.assetsCompletionToken,
            config: { ...PUBLISHED_SITE_FILE_SETTINGS, _redirects: versionUpload.redirectsFileContent },
          },
          annotations: { "workers/message": versionUpload.versionMessage },
        }),
      ],
      { type: "application/json" },
    ),
  );
  uploadForm.append(
    PUBLISHED_SITE_WORKER_MODULE_NAME,
    new File([versionUpload.publishedSiteWorkerModuleCode], PUBLISHED_SITE_WORKER_MODULE_NAME, {
      type: "application/javascript+module",
    }),
  );
  return uploadForm;
}

function isWorkerScriptNotFound(apiError: unknown): boolean {
  return (
    apiError instanceof CloudflareApiError &&
    (apiError.httpStatus === 404 || apiError.cloudflareErrorCodes.includes(WORKERS_SCRIPT_NOT_FOUND_ERROR_CODE))
  );
}
