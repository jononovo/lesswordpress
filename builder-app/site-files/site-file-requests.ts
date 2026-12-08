import { parseResponse } from "hono/client";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { builderApiClient } from "../builder-api/builder-api-client";
import { requireBuilderApiFileResponse } from "../builder-api/builder-api-file-response";

/** The files of a version of the site, with their content hashes: the one asked for, or else the one being edited (the draft, else the live version). */
export async function requestSiteFileList(siteId: string, versionId?: string) {
  const versionQuery = versionId === undefined ? {} : { version: versionId };
  return (await parseResponse(builderApiClient.sites[":siteId"].files.$get({ param: { siteId }, query: versionQuery }))).items;
}

export type SiteFile = Awaited<ReturnType<typeof requestSiteFileList>>[number];

const requestedSiteFileContents = new Map<string, Promise<Uint8Array<ArrayBuffer>>>();

/**
 * A site file's bytes by its content hash, fetched once and kept for the
 * visit: a content never changes under its hash, and the editor, the
 * preview and the news list read the same files again and again.
 */
export function requestSiteFileContent(contentHash: string): Promise<Uint8Array<ArrayBuffer>> {
  let siteFileContent = requestedSiteFileContents.get(contentHash);
  if (!siteFileContent) {
    siteFileContent = downloadSiteFileContent(contentHash);
    requestedSiteFileContents.set(contentHash, siteFileContent);
    // A failed fetch is tried again the next time the content is asked for.
    siteFileContent.catch(() => requestedSiteFileContents.delete(contentHash));
  }
  return siteFileContent;
}

/**
 * A site file's bytes by its content hash, not kept: an upload reads each
 * file once, and keeping a site's whole media library for the visit would
 * fill the tab's memory. The browser's own cache still has them.
 */
export async function downloadSiteFileContent(contentHash: string): Promise<Uint8Array<ArrayBuffer>> {
  const contentResponse = await requireBuilderApiFileResponse(
    builderApiClient["site-file-contents"][":contentHash"].$get({ param: { contentHash } }),
  );
  return new Uint8Array(await contentResponse.arrayBuffer());
}

/** Saves a site file's bytes where the API puts the member's saves: the draft, or the live version for people who can't publish. */
export async function saveSiteFile(siteId: string, filePath: string, fileContent: Uint8Array<ArrayBuffer>): Promise<void> {
  await parseResponse(
    builderApiClient.sites[":siteId"].files[":filePath{.+}"].$put(
      { param: { siteId, filePath }, header: { "x-content-hash": await hashSiteFileContent(fileContent) } },
      { init: { body: fileContent } },
    ),
  );
}

/** Moves or renames a site file; it keeps its content and its extension. */
export async function moveSiteFile(siteId: string, filePath: string, newPath: string): Promise<void> {
  await parseResponse(builderApiClient.sites[":siteId"].files[":filePath{.+}"].$patch({ param: { siteId, filePath }, json: { newPath } }));
}

export async function deleteSiteFile(siteId: string, filePath: string): Promise<void> {
  await parseResponse(builderApiClient.sites[":siteId"].files[":filePath{.+}"].$delete({ param: { siteId, filePath } }));
}
