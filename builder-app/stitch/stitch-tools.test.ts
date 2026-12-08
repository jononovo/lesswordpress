import { describe, expect, it, vi } from "vitest";
import { stitchTools, type StitchFileAccess } from "./stitch-tools";

/** A stand-in for the editor: these files, and every edit and new file kept as Stitch made it. */
function editorWith(savedFiles: Record<string, string>, editableFilePaths = Object.keys(savedFiles)) {
  const unsavedEdits = new Map<string, string>();
  const fileAccess: StitchFileAccess = {
    filePaths: Object.keys(savedFiles),
    openFile: null,
    readFileText: async (filePath) => {
      const fileText = unsavedEdits.get(filePath) ?? savedFiles[filePath];
      if (fileText === undefined) throw new Error(`There's no file at ${filePath}.`);
      return fileText;
    },
    canEditFile: (filePath) => editableFilePaths.includes(filePath),
    canCreateFile: (filePath) => filePath.startsWith("pages/"),
    editFile: vi.fn((filePath: string, fileText: string) => void unsavedEdits.set(filePath, fileText)),
    createFile: vi.fn(async () => undefined),
  };
  // The editor draws edits later; `turnEdits` stands in for what it hasn't drawn yet.
  const tools = stitchTools(() => ({ ...fileAccess, readFileText: (filePath) => Promise.resolve(savedFiles[filePath] ?? "") }), new Map());
  return { fileAccess, tools, unsavedEdits };
}

const TOOL_CALL = { toolCallId: "call-1", messages: [], context: {} };

describe("Stitch's tools", () => {
  it("replaces text that's in a file once, literally, and a second edit builds on the first", async () => {
    const { tools, unsavedEdits } = editorWith({ "styles.css": "h1 { color: red }\nh2 { color: red }" });

    expect(await tools.replaceInFile.execute!({ path: "/styles.css", find: "h1 { color: red }", replace: "h1 { color: $& }" }, TOOL_CALL)).toMatchObject({
      ok: true,
      path: "styles.css",
    });
    await tools.replaceInFile.execute!({ path: "styles.css", find: "h2 { color: red }", replace: "h2 { color: blue }" }, TOOL_CALL);

    expect(unsavedEdits.get("styles.css")).toBe("h1 { color: $& }\nh2 { color: blue }");
  });

  it("refuses a find that matches no place or several", async () => {
    const { tools, fileAccess } = editorWith({ "styles.css": "h1 { color: red }\nh2 { color: red }" });
    expect(await tools.replaceInFile.execute!({ path: "styles.css", find: "green", replace: "blue" }, TOOL_CALL)).toMatchObject({ ok: false });
    expect(await tools.replaceInFile.execute!({ path: "styles.css", find: "red", replace: "blue" }, TOOL_CALL)).toEqual({
      ok: false,
      reason: "`find` matches 2 places in styles.css. Add more surrounding context so the anchor is unique.",
    });
    expect(fileAccess.editFile).not.toHaveBeenCalled();
  });

  it("refuses to change a read-only guide, a file that isn't there, or one the member can't change", async () => {
    const { tools, fileAccess } = editorWith({ "pages/index.html": "<h1>Home</h1>", "config.json": "{}" }, ["pages/index.html"]);
    expect(await tools.editFile.execute!({ path: "skills/SITE.md", newContent: "" }, TOOL_CALL)).toEqual({ ok: false, reason: "skills/SITE.md is read-only." });
    expect(await tools.editFile.execute!({ path: "pages/about.html", newContent: "" }, TOOL_CALL)).toMatchObject({ ok: false });
    expect(await tools.editFile.execute!({ path: "config.json", newContent: "" }, TOOL_CALL)).toEqual({
      ok: false,
      reason: "This user doesn't have permission to change config.json.",
    });
    expect(fileAccess.editFile).not.toHaveBeenCalled();
  });

  it("reads the site skill, a docs page and a shared stylesheet, besides the site's files", async () => {
    const { tools } = editorWith({ "pages/index.html": "<h1>Home</h1>" });
    for (const readOnlyPath of ["skills/SITE.md", "docs/pages/modules/index.md", "shared-assets/styles.base.css"]) {
      expect(await tools.readFile.execute!({ path: readOnlyPath }, TOOL_CALL)).toMatchObject({ ok: true, path: readOnlyPath });
    }
    expect(await tools.readFile.execute!({ path: "pages/index.html" }, TOOL_CALL)).toEqual({ ok: true, path: "pages/index.html", content: "<h1>Home</h1>" });
  });

  it("creates a new file where the member may, and refuses one that's there", async () => {
    const { tools, fileAccess } = editorWith({ "pages/index.html": "<h1>Home</h1>" });
    expect(await tools.createFile.execute!({ path: "pages/about.html", content: "<h1>About</h1>" }, TOOL_CALL)).toEqual({ ok: true, path: "pages/about.html" });
    expect(fileAccess.createFile).toHaveBeenCalledWith("pages/about.html", "<h1>About</h1>");
    expect(await tools.createFile.execute!({ path: "pages/index.html", content: "" }, TOOL_CALL)).toMatchObject({ ok: false });
    expect(await tools.createFile.execute!({ path: "styles/extra.css", content: "" }, TOOL_CALL)).toMatchObject({ ok: false });
  });
});
