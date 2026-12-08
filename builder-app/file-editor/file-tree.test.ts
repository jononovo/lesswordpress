import { describe, expect, it } from "vitest";
import { buildFileTree, folderPathsOf, parentFolderLabel, parentFolderMovePath, subfolderMoveOptions } from "./file-tree";

const SITE_FILES = [
  { path: "styles.css", size: 10 },
  { path: "pages/team.html", size: 20 },
  { path: "pages/news/welcome.md", size: 30 },
  { path: "config.json", size: 40 },
  { path: "pages/index.html", size: 50 },
  { path: "images/logo.png", size: 60 },
];

describe("the file tree", () => {
  it("shows folders before files at every level, each in name order", () => {
    const tree = buildFileTree(SITE_FILES);
    expect(tree.map((node) => node.path)).toEqual(["images", "pages", "config.json", "styles.css"]);
    const pagesFolder = tree[1]!;
    expect(pagesFolder.kind === "folder" && pagesFolder.children.map((node) => node.path)).toEqual([
      "pages/news",
      "pages/index.html",
      "pages/team.html",
    ]);
    expect(tree[2]).toEqual({ kind: "file", name: "config.json", path: "config.json", size: 40 });
  });

  it("opens every folder a file is in", () => {
    expect(folderPathsOf("pages/news/welcome.md")).toEqual(["pages", "pages/news"]);
    expect(folderPathsOf("styles.css")).toEqual([]);
  });

  it("moves a file up one folder, and names that folder", () => {
    expect(parentFolderMovePath("pages/news/index.html")).toBe("pages/index.html");
    expect(parentFolderMovePath("pages/index.html")).toBe("index.html");
    expect(parentFolderMovePath("styles.css")).toBeNull();
    expect(parentFolderLabel("pages/news/index.html")).toBe("pages");
    expect(parentFolderLabel("pages/index.html")).toBe("(root)");
  });

  it("offers the folders inside a file's own folder to move it into", () => {
    expect(subfolderMoveOptions("pages/index.html", SITE_FILES)).toEqual(["pages/news"]);
    expect(subfolderMoveOptions("styles.css", SITE_FILES)).toEqual(["images", "pages"]);
    expect(subfolderMoveOptions("pages/news/welcome.md", SITE_FILES)).toEqual([]);
  });
});
