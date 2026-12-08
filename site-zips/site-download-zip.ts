import { strToU8, zipSync, type Zippable } from "fflate";
import siteSkill from "../skills/SITE.md?raw";
import generalFolderReadme from "./site-download-general-readme.md?raw";

/**
 * The folder a download holds beside the site's own folder when it's asked
 * for: the offline viewer, a README and the site skill. It's tooling, not
 * site content, so reading a site zip leaves it out.
 */
export const SITE_DOWNLOAD_GENERAL_FOLDER = "_general";

/** What a download holds: hosted's three Download options. */
export interface SiteDownloadChoices {
  /** Every site file outside `images/`: pages, stylesheets, header and footer, config.json, downloads. */
  files: boolean;
  /** The site's `images/` folder. */
  images: boolean;
  /** The `_general/` folder beside the site's own. */
  general: boolean;
}

/** A file put in a zip: its path there, and its bytes or its text. */
export interface ZippedFile {
  path: string;
  content: Uint8Array | string;
}

/** Does the download hold the site file? Files in `images/` come with Images, all the others with Files. */
export function siteDownloadHoldsFile(filePath: string, siteDownloadChoices: SiteDownloadChoices): boolean {
  return filePath.startsWith("images/") ? siteDownloadChoices.images : siteDownloadChoices.files;
}

/** The download's file name, as hosted names it: `<site id>-<version>.zip`. */
export function siteDownloadZipName(siteId: string, versionId: string): string {
  return `${siteId}-${versionId}.zip`;
}

/**
 * A version of a site as its download, laid out as hosted lays it out:
 *
 * - without the general folder, the chosen site files at the zip's root,
 *   at their paths in the site;
 * - with it, in a master folder `<site id>-<version>/`: the site files in
 *   `<site id>/`, and beside them `_general/` with its README, the site
 *   skill at `skills/SITE.md`, and the files the caller adds there (the
 *   offline viewer, which only a browser can draw).
 *
 * Files are stored, not compressed, as hosted's zips are.
 */
export function zipSiteDownload(siteDownload: {
  siteId: string;
  versionId: string;
  siteFiles: { filePath: string; content: Uint8Array }[];
  /** The files the caller adds to `_general/`; null for a download without the general folder. */
  generalFolderFiles: ZippedFile[] | null;
}): Uint8Array {
  const { siteId, versionId, siteFiles, generalFolderFiles } = siteDownload;
  const zippedFiles: Zippable = {};
  if (!generalFolderFiles) {
    for (const siteFile of siteFiles) zippedFiles[siteFile.filePath] = siteFile.content;
    return zipSync(zippedFiles, { level: 0 });
  }
  const masterFolder = `${siteId}-${versionId}`;
  for (const siteFile of siteFiles) zippedFiles[`${masterFolder}/${siteId}/${siteFile.filePath}`] = siteFile.content;
  const generalFolderContents: ZippedFile[] = [
    { path: "README.md", content: generalFolderReadme },
    { path: "skills/SITE.md", content: siteSkill },
    ...generalFolderFiles,
  ];
  for (const generalFile of generalFolderContents) {
    zippedFiles[`${masterFolder}/${SITE_DOWNLOAD_GENERAL_FOLDER}/${generalFile.path}`] =
      typeof generalFile.content === "string" ? strToU8(generalFile.content) : generalFile.content;
  }
  return zipSync(zippedFiles, { level: 0 });
}
