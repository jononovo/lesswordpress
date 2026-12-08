import { strFromU8, strToU8, zipSync, type Zippable } from "fflate";
import { describe, expect, it } from "vitest";
import { zipSiteDownload } from "./site-download-zip";
import { siteFilesInBundle, unzipSiteFiles } from "./site-zip-reading";

const LOGO = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const SITE_FILES = [
  { filePath: "config.json", content: strToU8('{ "id": "school" }') },
  { filePath: "pages/index.html", content: strToU8("<title>Home</title><h1>Welcome</h1>") },
  { filePath: "pages/_general/notes.html", content: strToU8("<h1>Notes</h1>") },
  { filePath: "images/logo.png", content: LOGO },
];
const MEGABYTE = 1024 * 1024;

function zipOf(filesByPath: Record<string, Uint8Array | string>): Uint8Array {
  const zippedFiles: Zippable = {};
  for (const [path, content] of Object.entries(filesByPath)) zippedFiles[path] = typeof content === "string" ? strToU8(content) : content;
  return zipSync(zippedFiles);
}

/** Each site file's text, or its bytes for an image, by its path. */
function siteFileContents(siteFiles: { filePath: string; content: Uint8Array }[]): Record<string, string | Uint8Array> {
  return Object.fromEntries(siteFiles.map(({ filePath, content }) => [filePath, filePath.startsWith("images/") ? content : strFromU8(content)]));
}

/** A folder picked to import, as the browser lists it: each file's path inside the picked folder, and its size. */
function pickedFolder(sizesByPath: Record<string, number>) {
  return Object.entries(sizesByPath).map(([pathInBundle, size]) => ({ pathInBundle, size }));
}

describe("reading a site zip", () => {
  it("reads a zip of a site's files as they are, and one of the folder holding them without that folder", () => {
    const zipOfFiles = zipOf(Object.fromEntries(SITE_FILES.map(({ filePath, content }) => [filePath, content])));
    expect(siteFileContents(unzipSiteFiles(zipOfFiles, "school"))).toEqual(siteFileContents(SITE_FILES));
    const zipOfFolder = zipOf(Object.fromEntries(SITE_FILES.map(({ filePath, content }) => [`My School Site/${filePath}`, content])));
    expect(siteFileContents(unzipSiteFiles(zipOfFolder, "school"))).toEqual(siteFileContents(SITE_FILES));
  });

  it("reads a download back to the site's files, with or without the general folder, for the same site or a new one", () => {
    for (const generalFolderFiles of [null, [{ path: "index.html", content: "<title>Site preview</title>" }]]) {
      const downloadZip = zipSiteDownload({ siteId: "school", versionId: "version-1", siteFiles: SITE_FILES, generalFolderFiles });
      expect(siteFileContents(unzipSiteFiles(downloadZip, "school"))).toEqual(siteFileContents(SITE_FILES));
      expect(siteFileContents(unzipSiteFiles(downloadZip, "school-copy"))).toEqual(siteFileContents(SITE_FILES));
    }
  });

  it("skips what macOS and Windows add to a zip or a folder", () => {
    const macZip = zipOf({
      "school/pages/index.html": "<h1>Welcome</h1>",
      "school/.DS_Store": "\u0000",
      "school/pages/Thumbs.db": "\u0000",
      "school/pages/desktop.ini": "[.ShellClassInfo]",
      "__MACOSX/school/pages/._index.html": "\u0000",
      "school/pages/._index.html": "\u0000",
    });
    expect(unzipSiteFiles(macZip, "school").map(({ filePath }) => filePath)).toEqual(["pages/index.html"]);
    expect(() => unzipSiteFiles(zipOf({ "__MACOSX/._school": "\u0000", ".DS_Store": "\u0000" }), "school")).toThrow("Zip contains no readable files");
  });

  it("refuses what isn't a zip", () => {
    expect(() => unzipSiteFiles(strToU8("<h1>Not a zip</h1>"), "school")).toThrow("Invalid zip file");
  });
});

describe("the files of a site zip or a picked folder", () => {
  it("reads paths with forward slashes and without a leading slash", () => {
    const siteFiles = siteFilesInBundle(pickedFolder({ "\\school\\pages\\index.html": 10, "/school/config.json": 10 }), "school", "Folder");
    expect(siteFiles.map(({ filePath }) => filePath)).toEqual(["pages/index.html", "config.json"]);
  });

  it("unwraps master folders until a site's own folder, unless that folder is named after the site", () => {
    const pagesOnly = pickedFolder({ "pages/index.html": 10, "pages/about.html": 10 });
    expect(siteFilesInBundle(pagesOnly, "school", "Folder").map(({ filePath }) => filePath)).toEqual(["pages/index.html", "pages/about.html"]);
    const siteCalledPages = pickedFolder({ "pages/pages/index.html": 10, "pages/config.json": 10 });
    expect(siteFilesInBundle(siteCalledPages, "pages", "Folder").map(({ filePath }) => filePath)).toEqual(["pages/index.html", "config.json"]);
  });

  it("leaves out the general folder at the top or in the master folder, but not a site's own folder of that name", () => {
    const unzippedDownload = pickedFolder({
      "school-version-1/_general/index.html": 10,
      "school-version-1/_general/data.js": 10,
      "school-version-1/school/pages/index.html": 10,
      "school-version-1/school/pages/_general/notes.html": 10,
    });
    expect(siteFilesInBundle(unzippedDownload, "school", "Folder").map(({ filePath }) => filePath)).toEqual(["pages/index.html", "pages/_general/notes.html"]);
    const downloadContents = pickedFolder({ "_general/index.html": 10, "school/pages/index.html": 10 });
    expect(siteFilesInBundle(downloadContents, "school", "Zip").map(({ filePath }) => filePath)).toEqual(["pages/index.html"]);
  });

  it("refuses a bundle over the API's limits, as hosted words it", () => {
    const thousandAndOneFiles = Object.fromEntries(Array.from({ length: 1001 }, (_, fileIndex) => [`pages/page-${fileIndex}.html`, 10]));
    expect(() => siteFilesInBundle(pickedFolder(thousandAndOneFiles), "school", "Zip")).toThrow("Zip exceeds 1000 file limit");
    expect(() => siteFilesInBundle(pickedFolder({ "downloads/film.mp4": 25 * MEGABYTE + 1 }), "school", "Folder")).toThrow(
      "downloads/film.mp4: File exceeds 25 MB limit",
    );
    const nineFilmsOf25Megabytes = Object.fromEntries(Array.from({ length: 9 }, (_, filmIndex) => [`downloads/film-${filmIndex}.mp4`, 25 * MEGABYTE]));
    expect(() => siteFilesInBundle(pickedFolder(nineFilmsOf25Megabytes), "school", "Folder")).toThrow("Folder total size exceeds 200 MB limit");
  });

  it("refuses a path that can't be a site file's, and a step out of the folder before it could pass for a master folder", () => {
    expect(() => siteFilesInBundle(pickedFolder({ "school/pages/index.html": 10, "school/setup.exe": 10 }), "school", "Folder")).toThrow(
      "setup.exe: File extension .exe is not allowed",
    );
    expect(() => siteFilesInBundle(pickedFolder({ "../pages/index.html": 10, "../config.json": 10 }), "school", "Zip")).toThrow(
      "../pages/index.html: Path contains illegal segments",
    );
  });
});
