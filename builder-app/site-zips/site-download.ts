import { siteDownloadHoldsFile, siteDownloadZipName, zipSiteDownload, type SiteDownloadChoices } from "../../site-zips/site-download-zip";
import { downloadSiteFileContent, requestSiteFileList } from "../site-files/site-file-requests";
import { siteVersionFolder } from "../site-files/site-version-folder";
import { drawOfflineSiteViewer } from "./offline-site-viewer";

/** How long the browser keeps a saved zip's bytes at its blob: address after the download starts. */
const SAVED_ZIP_ADDRESS_LIFETIME_MS = 60_000;

/**
 * "Versions → Download zip": the site's live version as a zip, built in the
 * browser with what hosted's Download options chose, and saved as
 * `<site id>-<version>.zip`. The chosen files are fetched by their content
 * hashes; with the general folder, the offline viewer's pages are drawn
 * from the same version.
 */
export async function downloadLiveSiteZip(
  site: { id: string; liveVersion: string },
  siteDownloadChoices: SiteDownloadChoices,
  turnstileSiteKey: string | undefined,
): Promise<void> {
  const liveVersionFiles = await requestSiteFileList(site.id, site.liveVersion);
  const chosenFiles = liveVersionFiles.filter((liveVersionFile) => siteDownloadHoldsFile(liveVersionFile.path, siteDownloadChoices));
  const [siteFiles, generalFolderFiles] = await Promise.all([
    Promise.all(chosenFiles.map(async (chosenFile) => ({ filePath: chosenFile.path, content: await downloadSiteFileContent(chosenFile.contentHash) }))),
    siteDownloadChoices.general ? drawOfflineSiteViewer(siteVersionFolder(liveVersionFiles, new Map()), site.id, turnstileSiteKey) : null,
  ]);
  const zipBytes = zipSiteDownload({ siteId: site.id, versionId: site.liveVersion, siteFiles, generalFolderFiles });
  saveZip(zipBytes as Uint8Array<ArrayBuffer>, siteDownloadZipName(site.id, site.liveVersion));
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
