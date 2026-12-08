import { parseResponse } from "hono/client";
import { isPublicSiteFilePath, renderStaticSiteFiles } from "../../site-renderer/build-static-site-files";
import {
  uploadPublishedSiteAssets,
  type PublishedSiteAsset,
  type PublishedSiteAssetsUploadCalls,
} from "../../site-publisher/published-site-assets-upload";
import { preparePublishedSiteFiles } from "../../site-publisher/published-site-files";
import { builderApiClient } from "../builder-api/builder-api-client";
import { requestOpenSiteRecord } from "../open-site/open-site-context";
import { downloadSiteFileContent, requestSiteFileList } from "../site-files/site-file-requests";
import { siteVersionFolder } from "../site-files/site-version-folder";
import { requestPublishedSiteSettings } from "./published-site-settings-context";

/** What an upload becomes: the live version, with the change count it was built from, or a version behind its preview link. */
type PublishedSiteVersionTarget = { makeLive: true; liveVersionChangeCount: number } | { makeLive: false };

/**
 * Puts the site's live version online: builds it in the browser, uploads
 * the files Cloudflare doesn't have yet and makes it live. The site's
 * record is read before its files are listed, so the change count the API
 * records as online is never ahead of what was built.
 */
export async function putSiteOnline(siteId: string): Promise<void> {
  const site = await requestOpenSiteRecord(siteId);
  await uploadPublishedSiteVersion(site, site.liveVersion, { makeLive: true, liveVersionChangeCount: site.liveVersionChangeCount });
}

/**
 * Share preview: uploads the site's draft as a version that isn't live,
 * and answers its preview link, which shows the draft as it is now.
 */
export async function shareSiteDraftPreview(siteId: string): Promise<string> {
  const site = await requestOpenSiteRecord(siteId);
  if (!site.draftVersion) throw new Error("There are no unpublished changes.");
  const { previewLink } = await uploadPublishedSiteVersion(site, site.draftVersion, { makeLive: false });
  if (!previewLink) throw new Error("Cloudflare gave no preview link: the account has no workers.dev subdomain yet.");
  return previewLink;
}

/**
 * Builds a version of the site with the renderer, over the version's file
 * list (the Turnstile key from the install's settings), and uploads it to
 * the site's Worker through the builder Worker's relay routes. Pages are
 * drawn and hashed in memory; images and downloads are known by the
 * content hashes in the file list, and only those Cloudflare asks for are
 * downloaded and sent.
 */
async function uploadPublishedSiteVersion(site: { id: string; domains: string[] }, siteVersion: string, versionTarget: PublishedSiteVersionTarget) {
  const [publishedSiteSettings, versionFiles] = await Promise.all([requestPublishedSiteSettings(), requestSiteFileList(site.id, siteVersion)]);
  const renderedSiteFiles = await renderStaticSiteFiles(siteVersionFolder(versionFiles, new Map()), {
    turnstileSiteKey: publishedSiteSettings.turnstileSiteKey ?? undefined,
  });
  const publicSiteAssets = versionFiles
    .filter((versionFile) => isPublicSiteFilePath(versionFile.path))
    .map(
      (publicFile): PublishedSiteAsset => ({
        sitePath: `/${publicFile.path}`,
        contentHash: publicFile.contentHash,
        size: publicFile.size,
        readFileContent: () => downloadSiteFileContent(publicFile.contentHash),
      }),
    );
  const { publishedSiteAssets, redirectsFileContent } = await preparePublishedSiteFiles(renderedSiteFiles, publicSiteAssets, site.domains[0]);
  const assetsCompletionToken = await uploadPublishedSiteAssets(builderRelayAssetsUploadCalls(site.id), publishedSiteAssets);
  return parseResponse(
    builderApiClient.sites[":siteId"]["published-site"].versions.$post({
      param: { siteId: site.id },
      json: { siteVersion, assetsCompletionToken, redirectsFileContent, ...versionTarget },
    }),
  );
}

/** Cloudflare's upload calls through the builder Worker, which holds the account's API token and passes each bucket on unread. */
function builderRelayAssetsUploadCalls(siteId: string): PublishedSiteAssetsUploadCalls {
  const publishedSiteRoutes = builderApiClient.sites[":siteId"]["published-site"];
  return {
    openUploadSession: (manifest) => parseResponse(publishedSiteRoutes["assets-upload-session"].$post({ param: { siteId }, json: { manifest } })),
    uploadBucket: async (uploadToken, bucketUploadForm) => {
      const { completionToken } = await parseResponse(
        publishedSiteRoutes["assets-upload"].$post({ param: { siteId }, header: { "x-assets-upload-token": uploadToken } }, { init: { body: bucketUploadForm } }),
      );
      return completionToken ?? undefined;
    },
  };
}
