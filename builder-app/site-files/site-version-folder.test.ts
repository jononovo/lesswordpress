import { describe, expect, it, vi } from "vitest";
import { siteVersionFolder } from "./site-version-folder";

const { savedContentsByHash } = vi.hoisted(() => ({ savedContentsByHash: new Map<string, Uint8Array>() }));

vi.mock("./site-file-requests", () => ({
  requestSiteFileContent: vi.fn(async (contentHash: string) => {
    const savedContent = savedContentsByHash.get(contentHash);
    if (!savedContent) throw new Error(`No content ${contentHash}`);
    return savedContent;
  }),
}));

const textEncoder = new TextEncoder();
const LOGO_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);

savedContentsByHash.set("index-hash", textEncoder.encode("<h1>Saved home</h1>"));
savedContentsByHash.set("styles-hash", textEncoder.encode("body { color: navy; }"));
savedContentsByHash.set("logo-hash", LOGO_BYTES);
savedContentsByHash.set("old-logo-hash", LOGO_BYTES);

const VERSION_FILES = [
  { path: "pages/index.html", contentHash: "index-hash" },
  { path: "styles.css", contentHash: "styles-hash" },
  { path: "images/logo.png", contentHash: "logo-hash" },
  { path: "images-old/logo.png", contentHash: "old-logo-hash" },
];

describe("a site version as a site folder", () => {
  it("reads the version's files by their content hash, as text or as bytes", async () => {
    const siteFolder = siteVersionFolder(VERSION_FILES, new Map());
    expect(await siteFolder.readTextFile("pages/index.html")).toBe("<h1>Saved home</h1>");
    expect(await siteFolder.readBinaryFile("images/logo.png")).toEqual(LOGO_BYTES);
    expect(await siteFolder.readTextFile("pages/missing.html")).toBeNull();
    expect(await siteFolder.readBinaryFile("images/missing.png")).toBeNull();
  });

  it("reads an unsaved edit instead of the saved file, as text and as bytes", async () => {
    const siteFolder = siteVersionFolder(VERSION_FILES, new Map([["styles.css", "body { color: crimson; }"]]));
    expect(await siteFolder.readTextFile("styles.css")).toBe("body { color: crimson; }");
    expect(await siteFolder.readBinaryFile("styles.css")).toEqual(textEncoder.encode("body { color: crimson; }"));
    expect(await siteFolder.readTextFile("pages/index.html")).toBe("<h1>Saved home</h1>");
  });

  it("reads and lists an edit at a path the version doesn't have as a new file", async () => {
    const siteFolder = siteVersionFolder(VERSION_FILES, new Map([["pages/news/fresh.md", "---\ntitle: Fresh\n---"]]));
    expect(await siteFolder.readTextFile("pages/news/fresh.md")).toBe("---\ntitle: Fresh\n---");
    expect(await siteFolder.listFilePaths("pages")).toEqual(["pages/index.html", "pages/news/fresh.md"]);
  });

  it("lists the files under a folder at any depth, and none beside it", async () => {
    const siteFolder = siteVersionFolder(VERSION_FILES, new Map());
    expect(await siteFolder.listFilePaths("images")).toEqual(["images/logo.png"]);
    expect(await siteFolder.listFilePaths("downloads")).toEqual([]);
  });
});
