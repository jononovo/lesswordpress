import { siteDownloadHoldsFile, siteDownloadZipName, zipSiteDownload, type SiteDownloadChoices } from "../../site-zips/site-download-zip";
import { downloadSiteFileContent, requestSiteFileList } from "../site-files/site-file-requests";
import { siteVersionFolder } from "../site-files/site-version-folder";
import { drawOfflineSiteViewer } from "./offline-site-viewer";

/** How long the browser keeps a saved zip's bytes at its blob: address after the download starts. */
const SAVED_ZIP_ADDRESS_LIFETIME_MS = 60_000;

/**
 * "Versions → a version's ⋯ → Download zip": that version of the site as a
 * zip, built in the browser with what hosted's Download options chose, and
 * saved as `<site id>-<version>.zip`. The chosen files are fetched by their
 * content hashes; with the general folder, the offline viewer's pages are
 * drawn from the same version.
 */
export async function downloadSiteVersionZip(
  siteId: string,
  versionId: string,
  siteDownloadChoices: SiteDownloadChoices,
  turnstileSiteKey: string | undefined,
): Promise<void> {
  const versionFiles = await requestSiteFileList(siteId, versionId);
  const chosenFiles = versionFiles.filter((versionFile) => siteDownloadHoldsFile(versionFile.path, siteDownloadChoices));
  const [siteFiles, generalFolderFiles] = await Promise.all([
    Promise.all(chosenFiles.map(async (chosenFile) => ({ filePath: chosenFile.path, content: await downloadSiteFileContent(chosenFile.contentHash) }))),
    siteDownloadChoices.general ? drawOfflineSiteViewer(siteVersionFolder(versionFiles, new Map()), siteId, turnstileSiteKey) : null,
  ]);
  const zipBytes = zipSiteDownload({ siteId, versionId, siteFiles, generalFolderFiles });
  saveZip(zipBytes, siteDownloadZipName(siteId, versionId));
}

/** Hands the zip to the browser's downloads, as a link to its bytes that's clicked. */
function saveZip(zipBytes: Uint8Array<ArrayBuffer>, zipName: string) {
  const zipAddress = URL.createObjectURL(new Blob([zipBytes], { type: "application/zip" }));
  const downloadLink = document.createElement("a");
  downloadLink.href = zipAddress;
  downloadLink.download = zipName;
  downloadLink.click();
  window.setTimeout(() => URL.revokeObjectURL(zipAddress), SAVED_ZIP_ADDRESS_LIFETIME_MS);
}
