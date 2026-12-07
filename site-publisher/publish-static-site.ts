import {
  CloudflareApiError,
  cloudflareAccountApiPath,
  requestCloudflareApi,
  type CloudflareAccountCredentials,
} from "./cloudflare-api-request";
import { uploadPublishedSiteAssets } from "./published-site-assets-upload";
import { attachPublishedSiteDomain } from "./published-site-domain-attachment";
import { createPublishedSiteSitemap } from "./published-site-sitemap";
import { PUBLISHED_SITE_WORKER_WRANGLER_CONFIG } from "./published-site-worker-config";
import {
  deployPublishedSiteWorkerVersion,
  enablePublishedSitePreviewLinks,
  publishedSiteVersionPreviewLink,
  uploadPublishedSiteWorkerVersion,
  type PublishedSiteWorkerBinding,
} from "./published-site-worker-versions";

/** Site ids become Worker names and addresses: lowercase words joined by single dashes, as hosted LessWordPress allows. */
const SITE_ID_RULE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SITE_ID_MAX_LENGTH = 30;

/** The install's settings every published site's Worker gets. */
export interface PublishedSiteInstallSettings {
  ipHashSalt: string;
  turnstileSecretKey: string | undefined;
  formNotificationFrom: string | undefined;
  formNotificationTo: string | undefined;
  formNotificationSubject: string | undefined;
}

export interface StaticSitePublication {
  siteId: string;
  siteDisplayName: string;
  /** Path in the site (no leading slash) → content, as the site renderer builds them. */
  staticSiteFiles: Map<string, string | Uint8Array>;
  installSettings: PublishedSiteInstallSettings;
  /** The built `published-site-worker/` script. */
  publishedSiteWorkerModuleCode: string;
  /** Make the new version live straight away; otherwise it waits behind its preview link. */
  makeLive: boolean;
  /** A hostname to attach to the site, on one of the account's zones. */
  siteHostname: string | undefined;
}

export interface StaticSitePublicationResult {
  publishedSiteWorkerName: string;
  versionId: string;
  previewLink: string | undefined;
  isLive: boolean;
  siteHostnames: string[];
}

/**
 * Publishes a built site to its own Worker: its files as static assets (only
 * changed files are sent), a sitemap when the site has a domain, and the
 * script that takes its form posts.
 */
export async function publishStaticSite(
  credentials: CloudflareAccountCredentials,
  publication: StaticSitePublication,
): Promise<StaticSitePublicationResult> {
  const publishedSiteWorkerName = publishedSiteWorkerNameForSite(publication.siteId);
  const attachedSiteHostnames = await listPublishedSiteHostnames(credentials, publishedSiteWorkerName);
  const siteHostnames = [...new Set([...(publication.siteHostname ? [publication.siteHostname] : []), ...attachedSiteHostnames])];

  const publishedSiteFiles = new Map(publication.staticSiteFiles);
  const redirectsFile = publishedSiteFiles.get("_redirects");
  publishedSiteFiles.delete("_redirects");
  if (siteHostnames[0] && !publishedSiteFiles.has("sitemap.xml")) {
    publishedSiteFiles.set("sitemap.xml", createPublishedSiteSitemap(`https://${siteHostnames[0]}`, publishedSiteFiles.keys()));
  }

  const textEncoder = new TextEncoder();
  const assetsCompletionToken = await uploadPublishedSiteAssets(
    credentials,
    publishedSiteWorkerName,
    [...publishedSiteFiles].map(([sitePath, fileContent]) => ({
      sitePath: `/${sitePath}`,
      fileContent: typeof fileContent === "string" ? textEncoder.encode(fileContent) : fileContent,
    })),
  );
  const uploadedVersion = await uploadPublishedSiteWorkerVersion(credentials, {
    publishedSiteWorkerName,
    publishedSiteWorkerModuleCode: publication.publishedSiteWorkerModuleCode,
    assetsCompletionToken,
    redirectsFileContent: typeof redirectsFile === "string" ? redirectsFile : undefined,
    bindings: publishedSiteWorkerBindings(publication, await findFormSubmissionsDatabaseId(credentials)),
    versionMessage: publication.makeLive ? "Published" : "Preview",
  });

  const previewLinkSuffix = await enablePublishedSitePreviewLinks(credentials, publishedSiteWorkerName);
  if (publication.makeLive && !uploadedVersion.isLive) {
    await deployPublishedSiteWorkerVersion(credentials, publishedSiteWorkerName, uploadedVersion.versionId, "Published");
  }
  if (publication.siteHostname && !attachedSiteHostnames.includes(publication.siteHostname)) {
    await attachPublishedSiteDomain(credentials, publishedSiteWorkerName, publication.siteHostname);
  }

  return {
    publishedSiteWorkerName,
    versionId: uploadedVersion.versionId,
    previewLink: previewLinkSuffix && publishedSiteVersionPreviewLink(uploadedVersion.versionId, previewLinkSuffix),
    isLive: publication.makeLive || uploadedVersion.isLive,
    siteHostnames,
  };
}

export function publishedSiteWorkerNameForSite(siteId: string): string {
  if (!SITE_ID_RULE.test(siteId) || siteId.length > SITE_ID_MAX_LENGTH) {
    throw new Error(
      `The site id "${siteId}" in config.json must be lowercase letters and digits joined by single dashes, at most ${SITE_ID_MAX_LENGTH} characters.`,
    );
  }
  return `lesswordpress-site-${siteId}`;
}

/** The bindings `published-site-worker/` reads, with the install's settings and the site's identity. */
export function publishedSiteWorkerBindings(
  publication: StaticSitePublication,
  formSubmissionsDatabaseId: string,
): PublishedSiteWorkerBinding[] {
  const { installSettings } = publication;
  const plainTextBinding = (name: string, text: string | undefined): PublishedSiteWorkerBinding => ({
    type: "plain_text",
    name,
    text: text ?? "",
  });
  return [
    { type: "d1", name: "DB", database_id: formSubmissionsDatabaseId },
    { type: "send_email", name: "FORM_EMAIL" },
    plainTextBinding("SITE_ID", publication.siteId),
    plainTextBinding("SITE_DISPLAY_NAME", publication.siteDisplayName),
    plainTextBinding("FORM_NOTIFICATION_TO", installSettings.formNotificationTo),
    plainTextBinding("FORM_NOTIFICATION_FROM", installSettings.formNotificationFrom),
    plainTextBinding("FORM_NOTIFICATION_SUBJECT", installSettings.formNotificationSubject),
    installSettings.turnstileSecretKey
      ? { type: "secret_text", name: "TURNSTILE_SECRET_KEY", text: installSettings.turnstileSecretKey }
      : plainTextBinding("TURNSTILE_SECRET_KEY", ""),
    { type: "secret_text", name: "IP_HASH_SALT", text: installSettings.ipHashSalt },
  ];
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

/** Hostnames already attached to the site's Worker; none for a site that hasn't been published. */
async function listPublishedSiteHostnames(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
): Promise<string[]> {
  const attachedDomains = await requestCloudflareApi<{ hostname: string }[]>(
    credentials,
    cloudflareAccountApiPath(credentials, `/workers/domains?service=${encodeURIComponent(publishedSiteWorkerName)}`),
    { method: "GET" },
  );
  return attachedDomains.map((attachedDomain) => attachedDomain.hostname);
}
