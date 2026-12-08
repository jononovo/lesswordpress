import { unzipSync, type UnzipFileFilter, type Unzipped } from "fflate";
import { checkSiteFilePath } from "../builder-worker/site-files/site-file-paths";
import { MAX_UPLOADED_SITE_BYTES, MAX_UPLOADED_SITE_FILE_BYTES, MAX_UPLOADED_SITE_FILES } from "../builder-worker/site-files/uploaded-site-file-limits";
import { SITE_DOWNLOAD_GENERAL_FOLDER } from "./site-download-general-folder";

/** A file in a site zip, or in a folder picked to import: its path there, and its size in bytes. */
export interface SiteBundleEntry {
  pathInBundle: string;
  size: number;
}

/** A site's own top-level files and folders, as hosted lists them: unwrapping master folders stops at one. */
const SITE_ROOT_NAMES = new Set([
  "pages",
  "images",
  "downloads",
  "header.html",
  "footer.html",
  "styles.css",
  "config.json",
  "robots.txt",
  "sitemap.xml",
  "favicon.ico",
]);

/** How many master folders, one inside another, are unwrapped at most, as hosted stops. */
const MAX_UNWRAPPED_MASTER_FOLDERS = 5;

/** Files an operating system adds to a folder or a zip it makes, besides macOS's `__MACOSX/` folder and its `._` files. */
const OPERATING_SYSTEM_FILE_NAMES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

const MEGABYTE = 1024 * 1024;

/**
 * The site files in a site zip or a folder picked to import, by hosted
 * LessWordPress's zip rules, so an import or an upload stops here, with a
 * readable reason, before anything is uploaded:
 *
 * - paths are read with `/` between folders and no leading slash, and a
 *   `..` step anywhere refuses the bundle;
 * - folders, and the files an operating system leaves (`__MACOSX/`,
 *   `.DS_Store`, `._` files, `Thumbs.db`, `desktop.ini`), are skipped;
 * - a download's `_general/` folder is left out, at the top or inside the
 *   master folder every file shares;
 * - the API's limits: 1000 files, 25 MB each, 200 MB in all;
 * - while every file is inside the same folder, that master folder is
 *   unwrapped, unless it's one of a site's own top-level names (`pages`,
 *   `config.json`, …) and not named after the site (`<site id>` or
 *   `<site id>-…`, as a download names its folders);
 * - each path left must be a site file's (`checkSiteFilePath`).
 *
 * `bundleKind` names the bundle in the reasons, as hosted does: "Zip
 * exceeds 1000 file limit", "Folder total size exceeds 200 MB limit".
 */
export function siteFilesInBundle<Entry extends SiteBundleEntry>(
  bundleEntries: readonly Entry[],
  siteId: string,
  bundleKind: "Zip" | "Folder",
): { filePath: string; bundleEntry: Entry }[] {
  const fileEntries = bundleEntries
    .map((bundleEntry) => ({ entryPath: bundleEntry.pathInBundle.replace(/\\/g, "/").replace(/^\/+/, ""), bundleEntry }))
    .filter(({ entryPath }) => entryPath !== "" && !entryPath.endsWith("/") && !isOperatingSystemFile(entryPath));
  // Before unwrapping, so a `..` folder can't pass for a master folder.
  const steppingOutEntry = fileEntries.find(({ entryPath }) => entryPath.split("/").includes(".."));
  if (steppingOutEntry) throw new Error(`${steppingOutEntry.entryPath}: Path contains illegal segments`);

  const siteEntries = withoutGeneralFolder(fileEntries);
  if (siteEntries.length > MAX_UPLOADED_SITE_FILES) throw new Error(`${bundleKind} exceeds ${MAX_UPLOADED_SITE_FILES} file limit`);
  let totalBytes = 0;
  for (const { entryPath, bundleEntry } of siteEntries) {
    if (bundleEntry.size > MAX_UPLOADED_SITE_FILE_BYTES) throw new Error(`${entryPath}: File exceeds ${MAX_UPLOADED_SITE_FILE_BYTES / MEGABYTE} MB limit`);
    totalBytes += bundleEntry.size;
  }
  if (totalBytes > MAX_UPLOADED_SITE_BYTES) throw new Error(`${bundleKind} total size exceeds ${MAX_UPLOADED_SITE_BYTES / MEGABYTE} MB limit`);
  if (siteEntries.length === 0) throw new Error(`${bundleKind} contains no readable files`);

  const sitePaths = unwrapMasterFolders(
    siteEntries.map(({ entryPath }) => entryPath),
    siteId,
  );
  return siteEntries.map(({ bundleEntry }, entryIndex) => {
    const sitePath = sitePaths[entryIndex]!;
    const checkedPath = checkSiteFilePath(sitePath);
    if ("pathProblem" in checkedPath) throw new Error(`${sitePath}: ${checkedPath.pathProblem}`);
    return { filePath: checkedPath.filePath, bundleEntry };
  });
}

/**
 * A site zip's files, for "Add new site → Import" and "Upload zip", by the
 * rules of `siteFilesInBundle`. The limits are checked against the sizes
 * the zip lists, before anything is unzipped, and only the files kept are.
 */
export function unzipSiteFiles(zipBytes: Uint8Array, siteId: string): { filePath: string; content: Uint8Array }[] {
  if (zipBytes.byteLength > MAX_UPLOADED_SITE_BYTES) throw new Error(`Zip exceeds ${MAX_UPLOADED_SITE_BYTES / MEGABYTE} MB limit`);
  const zipEntries: SiteBundleEntry[] = [];
  readZip(zipBytes, (zipEntry) => {
    zipEntries.push({ pathInBundle: zipEntry.name, size: zipEntry.originalSize });
    return false;
  });
  const siteFileEntries = siteFilesInBundle(zipEntries, siteId, "Zip");
  const keptEntryPaths = new Set(siteFileEntries.map(({ bundleEntry }) => bundleEntry.pathInBundle));
  const unzippedFiles = readZip(zipBytes, (zipEntry) => keptEntryPaths.has(zipEntry.name));
  return siteFileEntries.map(({ filePath, bundleEntry }) => ({ filePath, content: unzippedFiles[bundleEntry.pathInBundle]! }));
}

function readZip(zipBytes: Uint8Array, unzipsEntry: UnzipFileFilter): Unzipped {
  try {
    return unzipSync(zipBytes, { filter: unzipsEntry });
  } catch {
    throw new Error("Invalid zip file");
  }
}

function isOperatingSystemFile(entryPath: string): boolean {
  const pathSegments = entryPath.split("/");
  const fileName = pathSegments.at(-1)!;
  return pathSegments.includes("__MACOSX") || fileName.startsWith("._") || OPERATING_SYSTEM_FILE_NAMES.has(fileName);
}

/**
 * Leaves out a download's general folder, at the top or inside the master
 * folder every file shares. Deeper down, `_general` may be one of the
 * site's own folders.
 */
function withoutGeneralFolder<FileEntry extends { entryPath: string }>(fileEntries: FileEntry[]): FileEntry[] {
  const topSegments = new Set(fileEntries.map(({ entryPath }) => topSegmentOf(entryPath)));
  const masterFolder = topSegments.size === 1 ? [...topSegments][0]! : null;
  const generalFolderPrefixes = [`${SITE_DOWNLOAD_GENERAL_FOLDER}/`];
  if (masterFolder) generalFolderPrefixes.push(`${masterFolder}/${SITE_DOWNLOAD_GENERAL_FOLDER}/`);
  return fileEntries.filter(({ entryPath }) => !generalFolderPrefixes.some((generalFolderPrefix) => entryPath.startsWith(generalFolderPrefix)));
}

/**
 * The paths with each master folder taken off, one after another: a zip of
 * a site's folder (`school/pages/…`) or of a download's master folder
 * (`school-<version>/school/pages/…`).
 */
function unwrapMasterFolders(entryPaths: string[], siteId: string): string[] {
  let sitePaths = entryPaths;
  for (let unwrapCount = 0; unwrapCount < MAX_UNWRAPPED_MASTER_FOLDERS; unwrapCount++) {
    const topSegments = new Set(sitePaths.map(topSegmentOf));
    if (topSegments.size !== 1) break;
    const masterFolder = [...topSegments][0]!;
    const namedAfterSite = masterFolder === siteId || masterFolder.startsWith(`${siteId}-`);
    if (!namedAfterSite && SITE_ROOT_NAMES.has(masterFolder)) break;
    if (!sitePaths.every((sitePath) => sitePath.startsWith(`${masterFolder}/`))) break;
    sitePaths = sitePaths.map((sitePath) => sitePath.slice(masterFolder.length + 1));
  }
  return sitePaths;
}

function topSegmentOf(entryPath: string): string {
  const slashIndex = entryPath.indexOf("/");
  return slashIndex === -1 ? entryPath : entryPath.slice(0, slashIndex);
}
