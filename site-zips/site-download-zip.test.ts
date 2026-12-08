import { strFromU8, strToU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import siteSkill from "../skills/SITE.md?raw";
import { siteDownloadHoldsFile, siteDownloadZipName, zipSiteDownload } from "./site-download-zip";

const LOGO = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const SITE_FILES = [
  { filePath: "config.json", content: strToU8('{ "id": "school" }') },
  { filePath: "pages/index.html", content: strToU8("<title>Home</title><h1>Welcome</h1>") },
  { filePath: "images/logo.png", content: LOGO },
];

/** A zip's files by their paths, and how each was compressed. */
function readZip(zipBytes: Uint8Array) {
  const compressionsByPath = new Map<string, number>();
  const filesByPath = unzipSync(zipBytes, {
    filter: (zipEntry) => {
      compressionsByPath.set(zipEntry.name, zipEntry.compression);
      return true;
    },
  });
  return { filesByPath, compressionsByPath };
}

describe("a site's download", () => {
  it("holds the files in images/ with Images and every other file with Files, as hosted's options choose", () => {
    const filesOnly = { files: true, images: false, general: false };
    const imagesOnly = { files: false, images: true, general: false };
    expect(siteDownloadHoldsFile("pages/index.html", filesOnly)).toBe(true);
    expect(siteDownloadHoldsFile("downloads/brochure.pdf", filesOnly)).toBe(true);
    expect(siteDownloadHoldsFile("images/logo.png", filesOnly)).toBe(false);
    expect(siteDownloadHoldsFile("images/logo.png", imagesOnly)).toBe(true);
    expect(siteDownloadHoldsFile("pages/images.html", imagesOnly)).toBe(false);
  });

  it("is named after the site and the version, as hosted names it", () => {
    expect(siteDownloadZipName("school", "version-2026-12-07T21-17-00-123Z-a1b2c3")).toBe("school-version-2026-12-07T21-17-00-123Z-a1b2c3.zip");
  });

  it("puts the chosen files at the zip's root without the general folder, stored as hosted's zips are", () => {
    const { filesByPath, compressionsByPath } = readZip(zipSiteDownload({ siteId: "school", versionId: "version-1", siteFiles: SITE_FILES, generalFolderFiles: null }));
    expect(Object.keys(filesByPath).sort()).toEqual(["config.json", "images/logo.png", "pages/index.html"]);
    expect(filesByPath["images/logo.png"]).toEqual(LOGO);
    expect(strFromU8(filesByPath["pages/index.html"]!)).toBe("<title>Home</title><h1>Welcome</h1>");
    expect(new Set(compressionsByPath.values())).toEqual(new Set([0]));
  });

  it("puts the site folder and the general folder in a master folder, the general folder with its README, the site skill and the caller's files", () => {
    const { filesByPath } = readZip(
      zipSiteDownload({
        siteId: "school",
        versionId: "version-1",
        siteFiles: SITE_FILES.slice(0, 2),
        generalFolderFiles: [
          { path: "index.html", content: "<title>Site preview</title>" },
          { path: "shared-assets/news.css", content: strToU8(".news-card { display: block; }") },
        ],
      }),
    );
    expect(Object.keys(filesByPath).sort()).toEqual([
      "school-version-1/_general/README.md",
      "school-version-1/_general/index.html",
      "school-version-1/_general/shared-assets/news.css",
      "school-version-1/_general/skills/SITE.md",
      "school-version-1/school/config.json",
      "school-version-1/school/pages/index.html",
    ]);
    expect(strFromU8(filesByPath["school-version-1/_general/README.md"]!)).toContain("double-click `_general/index.html`");
    expect(strFromU8(filesByPath["school-version-1/_general/skills/SITE.md"]!)).toBe(siteSkill);
    expect(strFromU8(filesByPath["school-version-1/_general/index.html"]!)).toBe("<title>Site preview</title>");
    expect(strFromU8(filesByPath["school-version-1/_general/shared-assets/news.css"]!)).toBe(".news-card { display: block; }");
  });
});
