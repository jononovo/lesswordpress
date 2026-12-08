// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"handleDisabledFileLoadingAsSuccess":true}}
/**
 * Downloading a site's live version as a zip, built in the browser. Here a
 * stand-in for the builder API answers the file list and the contents.
 */
import { strFromU8, strToU8, unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { downloadLiveSiteZip } from "./site-download";

const SITE_FILES: Record<string, Uint8Array<ArrayBuffer>> = {
  "config.json": strToU8(JSON.stringify({ id: "school", displayName: "School" })) as Uint8Array<ArrayBuffer>,
  "pages/index.html": strToU8('<title>Home</title><h1>Welcome</h1><img src="/images/logo.png" alt="">') as Uint8Array<ArrayBuffer>,
  "images/logo.png": new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
};
const SITE = { id: "school", liveVersion: "version-1" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Downloads the live version with the choices, and answers the zip the browser was handed and its name. */
async function downloadWith(choices: { files: boolean; images: boolean; general: boolean }) {
  const listedFiles = await Promise.all(
    Object.entries(SITE_FILES).map(async ([path, content]) => ({ path, size: content.byteLength, contentHash: await hashSiteFileContent(content), ext: path.split(".").pop() })),
  );
  const contentRequests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const { pathname, search } = new URL(String(input), "http://builder.test");
      if (pathname === "/api/builder/sites/school/files" && search === "?version=version-1") return Response.json({ items: listedFiles });
      const listedFile = listedFiles.find(({ contentHash }) => pathname === `/api/builder/site-file-contents/${contentHash}`);
      if (!listedFile) return Response.json({ error: "Not found" }, { status: 404 });
      contentRequests.push(listedFile.path);
      return new Response(SITE_FILES[listedFile.path]);
    }),
  );
  let savedZip: Blob | undefined;
  vi.spyOn(URL, "createObjectURL").mockImplementation((zipBlob) => {
    savedZip = zipBlob as Blob;
    return "blob:site-zip";
  });
  const linkClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  await downloadLiveSiteZip(SITE, choices, undefined);
  const clickedLink = linkClick.mock.contexts[0] as HTMLAnchorElement;
  return { zipFiles: unzipSync(new Uint8Array(await savedZip!.arrayBuffer())), zipName: clickedLink.download, zipType: savedZip!.type, contentRequests };
}

describe("downloading a site's live version as a zip", () => {
  it("saves the files Files chooses, fetching only those, as <site id>-<version>.zip", async () => {
    const { zipFiles, zipName, zipType, contentRequests } = await downloadWith({ files: true, images: false, general: false });
    expect(zipName).toBe("school-version-1.zip");
    expect(zipType).toBe("application/zip");
    expect(Object.keys(zipFiles).sort()).toEqual(["config.json", "pages/index.html"]);
    expect(contentRequests.sort()).toEqual(["config.json", "pages/index.html"]);
  });

  it("adds the general folder with the offline viewer, whose pages are drawn from the version even without Files", async () => {
    const { zipFiles } = await downloadWith({ files: false, images: true, general: true });
    expect(Object.keys(zipFiles).sort()).toEqual([
      "school-version-1/_general/README.md",
      "school-version-1/_general/data.js",
      "school-version-1/_general/index.html",
      "school-version-1/_general/shared-assets/news.css",
      "school-version-1/_general/shared-assets/styles.base.css",
      "school-version-1/_general/shared-assets/tailwind-base.css",
      "school-version-1/_general/skills/SITE.md",
      "school-version-1/_general/viewer.js",
      "school-version-1/school/images/logo.png",
    ]);
    const viewerData = strFromU8(zipFiles["school-version-1/_general/data.js"]!);
    expect(viewerData).toContain("Welcome");
    expect(viewerData).toContain("../school/images/logo.png");
  });
});
