import { parseResponse } from "hono/client";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { siteFilesInBundle, unzipSiteFiles } from "../../site-zips/site-zip-reading";
import { builderApiClient } from "../builder-api/builder-api-client";

/** What the person picked to import: a site's folder, as the browser lists its files, or a site zip. */
export type PickedSiteBundle = { kind: "folder"; files: File[] } | { kind: "zip"; file: File };

/** How many files go up at once, each in its own request: as many as a browser opens to one host. */
const SITE_FILE_UPLOADS_AT_ONCE = 6;

/**
 * "Add new site → Import": the picked folder or zip is read in the browser
 * by the site zip rules, each file goes up by its content hash, and
 * `POST /api/builder/sites/import` makes the site from the list. Master
 * folders are unwrapped by the new site's id, as hosted does.
 */
export async function importPickedSiteBundle(newSite: { id: string; displayName: string; domains: string[] }, pickedSiteBundle: PickedSiteBundle) {
  const siteFiles = await readPickedSiteBundle(pickedSiteBundle, newSite.id);
  const uploadedSiteFiles = await uploadSiteFileContents(siteFiles);
  return parseResponse(builderApiClient.sites.import.$post({ json: { ...newSite, files: uploadedSiteFiles } }));
}

/**
 * "Versions → Upload zip": the zip is read the same way, its master
 * folders unwrapped by the site's id, and `POST
 * /api/builder/sites/:siteId/upload` makes its files the live version,
 * throwing away the draft.
 */
export async function uploadSiteZip(siteId: string, zipFile: File) {
  const siteFiles = await readPickedSiteBundle({ kind: "zip", file: zipFile }, siteId);
  const uploadedSiteFiles = await uploadSiteFileContents(siteFiles);
  return parseResponse(builderApiClient.sites[":siteId"].upload.$post({ param: { siteId }, json: { files: uploadedSiteFiles } }));
}

async function readPickedSiteBundle(pickedSiteBundle: PickedSiteBundle, siteId: string): Promise<{ filePath: string; content: Uint8Array }[]> {
  if (pickedSiteBundle.kind === "zip") return unzipSiteFiles(new Uint8Array(await pickedSiteBundle.file.arrayBuffer()), siteId);
  // A picked folder's files carry their paths inside it, the picked folder first.
  const pickedFolderEntries = pickedSiteBundle.files.map((pickedFile) => ({ pathInBundle: pickedFile.webkitRelativePath || pickedFile.name, size: pickedFile.size, pickedFile }));
  return Promise.all(
    siteFilesInBundle(pickedFolderEntries, siteId, "Folder").map(async ({ filePath, bundleEntry }) => ({
      filePath,
      content: new Uint8Array(await bundleEntry.pickedFile.arrayBuffer()),
    })),
  );
}

/**
 * Uploads each distinct content once, by its hash, to
 * `PUT /api/builder/site-file-contents/:contentHash`, a few at a time, and
 * lists the files as `POST /sites/import` and `/upload` take them.
 */
async function uploadSiteFileContents(siteFiles: { filePath: string; content: Uint8Array }[]) {
  const uploadedSiteFiles = await Promise.all(
    siteFiles.map(async ({ filePath, content }) => ({ filePath, contentHash: await hashSiteFileContent(content), size: content.byteLength })),
  );
  const contentsByHash = new Map(uploadedSiteFiles.map(({ contentHash }, fileIndex) => [contentHash, siteFiles[fileIndex]!.content]));
  const contentsToUpload = [...contentsByHash];
  async function uploadNextContents() {
    for (let nextContent = contentsToUpload.pop(); nextContent; nextContent = contentsToUpload.pop()) {
      const [contentHash, content] = nextContent;
      // A file's bytes are never in shared memory, which is all fetch refuses.
      await parseResponse(
        builderApiClient["site-file-contents"][":contentHash"].$put({ param: { contentHash } }, { init: { body: content as Uint8Array<ArrayBuffer> } }),
      );
    }
  }
  await Promise.all(Array.from({ length: SITE_FILE_UPLOADS_AT_ONCE }, uploadNextContents));
  return uploadedSiteFiles;
}
