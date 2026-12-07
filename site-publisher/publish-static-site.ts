import {
  CloudflareApiError,
  cloudflareAccountApiPath,
  requestCloudflareApi,
  type CloudflareAccountCredentials,
} from "./cloudflare-api-request";
import { uploadPublishedSiteAssets, type PublishedSiteAsset } from "./published-site-assets-upload";
import { attachPublishedSiteDomain, listPublishedSiteHostnames } from "./published-site-domain-attachment";
import { createPublishedSiteSitemap } from "./published-site-sitemap";
import { PUBLISHED_SITE_WORKER_WRANGLER_CONFIG } from "./published-site-worker-config";
import { publishedSiteWorkerNameForSite } from "./published-site-worker-name";
import {
  deployPublishedSiteWorkerVersion,
  enablePublishedSitePreviewLinks,
  publishedSiteVersionPreviewLink,
  uploadPublishedSiteWorkerVersion,
  type PublishedSiteWorkerBinding,
} from "./published-site-worker-versions";

/** The install's settings every published site's Worker gets. */
export interface PublishedSiteInstallSettings {
  ipHashSalt: string;
  turnstileSecretKey: string | undefined;
  formNotificationFrom: string | undefined;
  formNotificationTo: string | undefined;
  formNotificationSubject: string | undefined;
}

/** What every version of a site's Worker is made with. */
interface PublishedSiteWorkerVersionSettings {
  siteId: string;
  siteDisplayName: string;
  installSettings: PublishedSiteInstallSettings;
  /** The built `published-site-worker/` script. */
  publishedSiteWorkerModuleCode: string;
  /** Make the new version live straight away; otherwise it waits behind its preview link. */
  makeLive: boolean;
}

/** A built site, as the CLI publishes it. */
export interface StaticSitePublication extends PublishedSiteWorkerVersionSettings {
  /** Path in the site (no leading slash) → content, as the site renderer builds them. */
  staticSiteFiles: Map<string, string | Uint8Array>;
  /** A hostname to attach to the site, on one of the account's zones. */
  siteHostname: string | undefined;
}

/** A site whose files are uploaded already, ready for its Worker version. */
export interface UploadedSiteVersion extends PublishedSiteWorkerVersionSettings {
  /** The completion token from uploading the site's files (`published-site-assets-upload.ts`). */
  assetsCompletionToken: string;
  /** Contents of the site's `_redirects` file, which Cloudflare takes as a setting, not a file. */
  redirectsFileContent: string | undefined;
  /** Hostnames to serve the site at; any not attached yet are attached. */
  siteHostnames: string[];
}

export interface StaticSitePublicationResult {
  publishedSiteWorkerName: string;
  versionId: string;
  previewLink: string | undefined;
  isLive: boolean;
  siteHostnames: string[];
}

/**
 * Publishes a built site to its own Worker, as the CLI does: its files as
 * static assets (only changed files are sent), a sitemap when the site has
 * a domain, and the script that takes its form posts.
 */
export async function publishStaticSite(
  credentials: CloudflareAccountCredentials,
  publication: StaticSitePublication,
): Promise<StaticSitePublicationResult> {
  const publishedSiteWorkerName = publishedSiteWorkerNameForSite(publication.siteId);
  const attachedSiteHostnames = await listPublishedSiteHostnames(credentials, publishedSiteWorkerName);
  const siteHostnames = [...new Set([...(publication.siteHostname ? [publication.siteHostname] : []), ...attachedSiteHostnames])];
  const { publishedSiteAssets, redirectsFileContent } = preparePublishedSiteFiles(publication.staticSiteFiles, siteHostnames[0]);

  return publishUploadedSiteVersion(credentials, {
    siteId: publication.siteId,
    siteDisplayName: publication.siteDisplayName,
    installSettings: publication.installSettings,
    publishedSiteWorkerModuleCode: publication.publishedSiteWorkerModuleCode,
    makeLive: publication.makeLive,
    assetsCompletionToken: await uploadPublishedSiteAssets(credentials, publishedSiteWorkerName, publishedSiteAssets),
    redirectsFileContent,
    siteHostnames,
  });
}

/**
 * The rest of a publish once the site's files are uploaded, shared by the
 * CLI and the builder's Publish and Share preview: uploads the Worker
 * version (the script, its bindings and the redirects), turns on preview
 * links, makes the version live when asked, and attaches new hostnames.
 */
export async function publishUploadedSiteVersion(
  credentials: CloudflareAccountCredentials,
  uploadedSiteVersion: UploadedSiteVersion,
): Promise<StaticSitePublicationResult> {
  const publishedSiteWorkerName = publishedSiteWorkerNameForSite(uploadedSiteVersion.siteId);
  const uploadedVersion = await uploadPublishedSiteWorkerVersion(credentials, {
    publishedSiteWorkerName,
    publishedSiteWorkerModuleCode: uploadedSiteVersion.publishedSiteWorkerModuleCode,
    assetsCompletionToken: uploadedSiteVersion.assetsCompletionToken,
    redirectsFileContent: uploadedSiteVersion.redirectsFileContent,
    bindings: publishedSiteWorkerBindings(uploadedSiteVersion, await findFormSubmissionsDatabaseId(credentials)),
    versionMessage: uploadedSiteVersion.makeLive ? "Published" : "Preview",
  });

  const previewLinkSuffix = await enablePublishedSitePreviewLinks(credentials, publishedSiteWorkerName);
  if (uploadedSiteVersion.makeLive && !uploadedVersion.isLive) {
    await deployPublishedSiteWorkerVersion(credentials, publishedSiteWorkerName, uploadedVersion.versionId, "Published");
  }
  const attachedSiteHostnames = await listPublishedSiteHostnames(credentials, publishedSiteWorkerName);
  for (const siteHostname of uploadedSiteVersion.siteHostnames) {
    if (!attachedSiteHostnames.includes(siteHostname)) await attachPublishedSiteDomain(credentials, publishedSiteWorkerName, siteHostname);
  }

  return {
    publishedSiteWorkerName,
    versionId: uploadedVersion.versionId,
    previewLink: previewLinkSuffix && publishedSiteVersionPreviewLink(uploadedVersion.versionId, previewLinkSuffix),
    isLive: uploadedSiteVersion.makeLive || uploadedVersion.isLive,
    siteHostnames: uploadedSiteVersion.siteHostnames,
  };
}

/** The bindings `published-site-worker/` reads, with the install's settings and the site's identity. */
export function publishedSiteWorkerBindings(
  publishedSite: Pick<PublishedSiteWorkerVersionSettings, "siteId" | "siteDisplayName" | "installSettings">,
  formSubmissionsDatabaseId: string,
): PublishedSiteWorkerBinding[] {
  const { installSettings } = publishedSite;
  const plainTextBinding = (name: string, text: string | undefined): PublishedSiteWorkerBinding => ({
    type: "plain_text",
    name,
    text: text ?? "",
  });
  return [
    { type: "d1", name: "DB", database_id: formSubmissionsDatabaseId },
    { type: "send_email", name: "FORM_EMAIL" },
    plainTextBinding("SITE_ID", publishedSite.siteId),
    plainTextBinding("SITE_DISPLAY_NAME", publishedSite.siteDisplayName),
    plainTextBinding("FORM_NOTIFICATION_TO", installSettings.formNotificationTo),
    plainTextBinding("FORM_NOTIFICATION_FROM", installSettings.formNotificationFrom),
    plainTextBinding("FORM_NOTIFICATION_SUBJECT", installSettings.formNotificationSubject),
    installSettings.turnstileSecretKey
      ? { type: "secret_text", name: "TURNSTILE_SECRET_KEY", text: installSettings.turnstileSecretKey }
      : plainTextBinding("TURNSTILE_SECRET_KEY", ""),
    { type: "secret_text", name: "IP_HASH_SALT", text: installSettings.ipHashSalt },
  ];
}

/**
 * A built site's files as Cloudflare takes them: `_redirects` apart, since
 * it is a setting rather than a file, and a sitemap for the site's domain.
 */
function preparePublishedSiteFiles(
  staticSiteFiles: Map<string, string | Uint8Array>,
  primarySiteHostname: string | undefined,
): { publishedSiteAssets: PublishedSiteAsset[]; redirectsFileContent: string | undefined } {
  const publishedSiteFiles = new Map(staticSiteFiles);
  const redirectsFile = publishedSiteFiles.get("_redirects");
  publishedSiteFiles.delete("_redirects");
  if (primarySiteHostname && !publishedSiteFiles.has("sitemap.xml")) {
    publishedSiteFiles.set("sitemap.xml", createPublishedSiteSitemap(`https://${primarySiteHostname}`, publishedSiteFiles.keys()));
  }
  const textEncoder = new TextEncoder();
  return {
    publishedSiteAssets: [...publishedSiteFiles].map(([sitePath, fileContent]) => ({
      sitePath: `/${sitePath}`,
      fileContent: typeof fileContent === "string" ? textEncoder.encode(fileContent) : fileContent,
    })),
    redirectsFileContent: typeof redirectsFile === "string" ? redirectsFile : undefined,
  };
}

/** The id of the D1 database named in `published-site-worker/wrangler.jsonc`, which keeps form submissions. */
async function findFormSubmissionsDatabaseId(credentials: CloudflareAccountCredentials): Promise<string> {
  const databaseName = PUBLISHED_SITE_WORKER_WRANGLER_CONFIG.d1_databases[0]?.database_name ?? "lesswordpress";
  try {
    const formSubmissionsDatabase = await requestCloudflareApi<{ uuid: string }>(
      credentials,
      cloudflareAccountApiPath(credentials, `/d1/database/${encodeURIComponent(databaseName)}?fields=uuid,name`),
      { method: "GET" },
    );
    return formSubmissionsDatabase.uuid;
  } catch (lookupError) {
    if (lookupError instanceof CloudflareApiError && lookupError.httpStatus === 404) {
      throw new Error(`The D1 database "${databaseName}" doesn't exist yet. Create it as skills/SETUP.md describes.`);
    }
    throw lookupError;
  }
}
