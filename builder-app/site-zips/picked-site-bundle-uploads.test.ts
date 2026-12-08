/**
 * Importing a site from a picked folder or zip, and uploading a zip as a
 * site's live version: the files are read in the browser and go up one
 * request each. Here a stand-in for the builder API
 * records the calls and answers as the Worker would.
 */
import { strToU8, zipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { importPickedSiteBundle, uploadSiteZip } from "./picked-site-bundle-uploads";

const HOME_PAGE = strToU8("<title>Home</title><h1>Welcome</h1>");
const LOGO = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const NEW_SITE = { id: "school", displayName: "School", domains: ["school.example.org"] };

interface BuilderApiCall {
  method: string;
  path: string;
  body: unknown;
}

afterEach(() => vi.unstubAllGlobals());

function fakeBuilderApi() {
  const builderApiCalls: BuilderApiCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const { pathname } = new URL(String(input), "http://builder.test");
      const method = init.method ?? "GET";
      builderApiCalls.push({ method, path: pathname, body: typeof init.body === "string" ? JSON.parse(init.body) : init.body });
      if (method === "PUT" && pathname.startsWith("/api/builder/site-file-contents/")) return Response.json({ ok: true });
      if (method === "POST" && pathname === "/api/builder/sites/import") {
        return Response.json({ id: "school", fileCount: 3, warnings: [] }, { status: 201 });
      }
      if (method === "POST" && pathname === "/api/builder/sites/school/upload") return Response.json({ version: "version-2", files: 1 });
      return Response.json({ error: "Not found" }, { status: 404 });
    }),
  );
  return builderApiCalls;
}

/** A file of a picked folder, as the browser gives it: named, with its path inside the picked folder. */
function pickedFolderFile(relativePath: string, content: Uint8Array<ArrayBuffer>): File {
  const pickedFile = new File([content], relativePath.slice(relativePath.lastIndexOf("/") + 1));
  Object.defineProperty(pickedFile, "webkitRelativePath", { value: relativePath });
  return pickedFile;
}

describe("importing a picked folder or zip", () => {
  it("uploads each content once by its hash, then makes the site from the file list", async () => {
    const builderApiCalls = fakeBuilderApi();
    const pickedFiles = [
      pickedFolderFile("My School/pages/index.html", HOME_PAGE),
      pickedFolderFile("My School/pages/home-copy.html", HOME_PAGE),
      pickedFolderFile("My School/images/logo.png", LOGO),
      pickedFolderFile("My School/.DS_Store", new Uint8Array([0])),
    ];
    expect(await importPickedSiteBundle(NEW_SITE, { kind: "folder", files: pickedFiles })).toEqual({ id: "school", fileCount: 3, warnings: [] });

    const [homePageHash, logoHash] = await Promise.all([hashSiteFileContent(HOME_PAGE), hashSiteFileContent(LOGO)]);
    const contentUploads = builderApiCalls.filter(({ method }) => method === "PUT");
    expect(contentUploads.map(({ path }) => path).sort()).toEqual([`/api/builder/site-file-contents/${homePageHash}`, `/api/builder/site-file-contents/${logoHash}`].sort());
    expect(contentUploads.find(({ path }) => path.endsWith(logoHash))!.body).toEqual(LOGO);
    expect(builderApiCalls.at(-1)).toEqual({
      method: "POST",
      path: "/api/builder/sites/import",
      body: {
        ...NEW_SITE,
        files: [
          { filePath: "pages/index.html", contentHash: homePageHash, size: HOME_PAGE.byteLength },
          { filePath: "pages/home-copy.html", contentHash: homePageHash, size: HOME_PAGE.byteLength },
          { filePath: "images/logo.png", contentHash: logoHash, size: LOGO.byteLength },
        ],
      },
    });
  });

  it("reads a zip the same way, unwrapping its master folders by the new site's id", async () => {
    const builderApiCalls = fakeBuilderApi();
    const downloadZip = zipSync({ "school-version-1/_general/index.html": strToU8("<title>Site preview</title>"), "school-version-1/school/pages/index.html": HOME_PAGE });
    await importPickedSiteBundle(NEW_SITE, { kind: "zip", file: new File([downloadZip], "school-version-1.zip") });
    expect((builderApiCalls.at(-1)!.body as { files: { filePath: string }[] }).files.map(({ filePath }) => filePath)).toEqual(["pages/index.html"]);
  });

  it("uploads nothing when the zip rules refuse the folder", async () => {
    const builderApiCalls = fakeBuilderApi();
    const pickedFiles = [pickedFolderFile("My School/pages/index.html", HOME_PAGE), pickedFolderFile("My School/setup.exe", new Uint8Array([0x4d, 0x5a]))];
    await expect(importPickedSiteBundle(NEW_SITE, { kind: "folder", files: pickedFiles })).rejects.toThrow("setup.exe: File extension .exe is not allowed");
    expect(builderApiCalls).toEqual([]);
  });

  it("uploads a zip as the site's live version, unwrapping its master folders by the site's id", async () => {
    const builderApiCalls = fakeBuilderApi();
    const downloadZip = zipSync({ "school-version-1/school/pages/index.html": HOME_PAGE, "school-version-1/_general/README.md": strToU8("# Site export bundle") });
    expect(await uploadSiteZip("school", new File([downloadZip], "school-version-1.zip"))).toEqual({ version: "version-2", files: 1 });
    expect(builderApiCalls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      `PUT /api/builder/site-file-contents/${await hashSiteFileContent(HOME_PAGE)}`,
      "POST /api/builder/sites/school/upload",
    ]);
    expect(builderApiCalls.at(-1)!.body).toEqual({ files: [{ filePath: "pages/index.html", contentHash: await hashSiteFileContent(HOME_PAGE), size: HOME_PAGE.byteLength }] });
  });
});
