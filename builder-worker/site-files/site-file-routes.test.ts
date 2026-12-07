import { desc } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLogTable } from "../../database/audit-log-table";
import { DEFAULT_SITE_TEMPLATE_FILES } from "../../site-templates/default-site-template";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";
import { findSiteVersionFile } from "./site-version-file-records";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const EDITOR = "editor@example.org";
const NEWS_CONTRIBUTOR = "news@example.org";

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(ADMIN, "admin");
  await builderPlatform.addMember(EDITOR, "editor");
  await builderPlatform.addMember(NEWS_CONTRIBUTOR, "news-contributor");
});

afterAll(() => builderPlatform.dispose());

function saveFile(memberEmail: string, siteId: string, filePath: string, fileText: string) {
  return builderPlatform.putFileAs(memberEmail, `/api/builder/sites/${siteId}/files/${filePath}`, fileText);
}

async function readFileText(siteId: string, filePath: string, versionId?: string) {
  const response = await builderPlatform.requestAs(
    EDITOR,
    `/api/builder/sites/${siteId}/files/${filePath}${versionId ? `?version=${versionId}` : ""}`,
  );
  return response.status === 200 ? response.text() : response.status;
}

async function latestAuditEntries(count: number) {
  return builderPlatform.database.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(count);
}

describe("a site's files", () => {
  it("lists the edited version's files with their content hashes", async () => {
    await builderPlatform.createSiteAs(ADMIN, "files-tree");
    const response = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/files-tree/files");
    const { items } = await response.json<{ items: { path: string; size: number; contentHash: string; ext: string }[] }>();
    expect(items.map((item) => item.path)).toEqual(Object.keys(DEFAULT_SITE_TEMPLATE_FILES).sort());
    expect(items.find((item) => item.path === "pages/index.html")).toEqual({
      path: "pages/index.html",
      size: new TextEncoder().encode(DEFAULT_SITE_TEMPLATE_FILES["pages/index.html"]).byteLength,
      contentHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      ext: "html",
    });
  });

  it("reads a file's bytes, and refuses paths outside the rules", async () => {
    await builderPlatform.createSiteAs(ADMIN, "files-read");
    const response = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/files-read/files/pages/index.html");
    expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("content-security-policy")).toBe("sandbox");
    expect(await response.text()).toBe(DEFAULT_SITE_TEMPLATE_FILES["pages/index.html"]);
    expect(await readFileText("files-read", "pages/missing.html")).toBe(404);
    expect(await readFileText("files-read", "pages/script.php")).toBe(400);
    expect(await readFileText("files-read", "..%2Fsecrets.json")).toBe(400);
    expect((await builderPlatform.requestAs(EDITOR, "/api/builder/sites/no-such-site/files")).status).toBe(404);
  });
});

describe("where a save goes", () => {
  it("puts an editor's save in a draft opened from the live version, and leaves the live version alone", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "drafts-site");

    const response = await saveFile(EDITOR, "drafts-site", "pages/index.html", "<h1>Draft</h1>");

    expect(response.status).toBe(200);
    const { draftVersion } = await response.json<{ ok: true; draftVersion: string }>();
    const site = await builderPlatform.findSite("drafts-site");
    expect(site.draftVersion).toBe(draftVersion);
    expect(site.liveVersion).toBe(liveVersion);
    expect(await readFileText("drafts-site", "pages/index.html")).toBe("<h1>Draft</h1>");
    expect(await readFileText("drafts-site", "pages/index.html", liveVersion)).toBe(DEFAULT_SITE_TEMPLATE_FILES["pages/index.html"]);
    expect(await readFileText("drafts-site", "styles.css")).toBe(DEFAULT_SITE_TEMPLATE_FILES["styles.css"]);
    const [fileSave, draftOpening] = await latestAuditEntries(2);
    expect(draftOpening).toMatchObject({ action: "version.create", target: draftVersion, metadata: { fromVersion: liveVersion, kind: "draft" } });
    expect(fileSave).toMatchObject({ action: "file.save", actorEmail: EDITOR, target: "pages/index.html", metadata: { version: draftVersion } });

    const secondResponse = await saveFile(ADMIN, "drafts-site", "styles.css", "body {}");
    expect(await secondResponse.json()).toEqual({ ok: true, draftVersion });
  });

  it("puts a news contributor's post live straight away, and into the open draft", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "news-live");
    const { draftVersion } = await (await saveFile(EDITOR, "news-live", "pages/index.html", "<h1>Draft</h1>")).json<{ draftVersion: string }>();

    const response = await saveFile(NEWS_CONTRIBUTOR, "news-live", "pages/news/hello.md", "# Hello");

    expect(await response.json()).toEqual({ ok: true, draftVersion: null });
    expect(await readFileText("news-live", "pages/news/hello.md", liveVersion)).toBe("# Hello");
    expect(await readFileText("news-live", "pages/news/hello.md", draftVersion)).toBe("# Hello");
  });

  it("on a locked site, puts an admin's new news post live without a draft, and refuses everything else", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "locked-news");
    await builderPlatform.requestAs(ADMIN, "/api/builder/sites/locked-news/lock", { method: "POST" });

    const response = await saveFile(ADMIN, "locked-news", "pages/news/locked.md", "# Locked");

    expect(await response.json()).toEqual({ ok: true, draftVersion: null });
    expect((await builderPlatform.findSite("locked-news")).draftVersion).toBeNull();
    expect(await readFileText("locked-news", "pages/news/locked.md", liveVersion)).toBe("# Locked");
    expect((await saveFile(ADMIN, "locked-news", "pages/news/locked.md", "# Changed")).status).toBe(423);
    expect((await saveFile(ADMIN, "locked-news", "pages/index.html", "<h1>No</h1>")).status).toBe(423);
  });
});

describe("saving a file", () => {
  it("keeps to the path rules, the role's paths and the size limits", async () => {
    await builderPlatform.createSiteAs(ADMIN, "save-rules");
    expect((await saveFile(EDITOR, "save-rules", "pages/script.php", "<?php")).status).toBe(400);
    expect((await saveFile(EDITOR, "save-rules", "_general/viewer.js", "x")).status).toBe(403);
    expect((await saveFile(NEWS_CONTRIBUTOR, "save-rules", "pages/about.html", "<h1>About</h1>")).status).toBe(403);
    expect((await saveFile(EDITOR, "save-rules", "pages/big.html", "x".repeat(2 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await saveFile(EDITOR, "save-rules", "pages/spaced name.html", "<h1>Spaces are fine</h1>")).status).toBe(200);
  });

  it("needs the content hash and the Content-Length", async () => {
    await builderPlatform.createSiteAs(ADMIN, "save-headers");
    const withoutHash = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/save-headers/files/pages/a.html", {
      method: "PUT",
      headers: { "content-length": "3" },
      body: "abc",
    });
    expect(withoutHash.status).toBe(400);
    const withoutLength = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/save-headers/files/pages/a.html", {
      method: "PUT",
      headers: { "x-content-hash": "a".repeat(64) },
      body: "abc",
    });
    expect(withoutLength.status).toBe(411);
  });

  it("refuses bytes that don't match their content hash, and saves nothing", async () => {
    await builderPlatform.createSiteAs(ADMIN, "save-hash-check");
    const response = await builderPlatform.putFileAs(EDITOR, "/api/builder/sites/save-hash-check/files/pages/a.html", "<h1>Sent</h1>", {
      "x-content-hash": "a".repeat(64),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "The file's content doesn't match its content hash." });
    expect(await readFileText("save-hash-check", "pages/a.html")).toBe(404);
  });
});

describe("moving and deleting a file", () => {
  it("moves a file in the draft, keeping its content", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "move-site");
    const response = await builderPlatform.sendJsonAs(EDITOR, "PATCH", "/api/builder/sites/move-site/files/pages/team.html", {
      newPath: "pages/about/team.html",
    });

    expect(response.status).toBe(200);
    const { draftVersion } = await response.json<{ draftVersion: string }>();
    expect(await readFileText("move-site", "pages/about/team.html")).toBe(DEFAULT_SITE_TEMPLATE_FILES["pages/team.html"]);
    expect(await readFileText("move-site", "pages/team.html")).toBe(404);
    expect(await findSiteVersionFile(builderPlatform.database, liveVersion, "pages/team.html")).toBeDefined();
    const [moveEntry] = await latestAuditEntries(1);
    expect(moveEntry).toMatchObject({ action: "file.move", target: "pages/about/team.html", metadata: { version: draftVersion, movedFrom: "pages/team.html" } });
  });

  it("refuses a move that changes the extension, lands on a file, starts from nothing, or a role without files.delete", async () => {
    await builderPlatform.createSiteAs(ADMIN, "move-rules");
    const moveFile = (memberEmail: string, filePath: string, newPath: string) =>
      builderPlatform.sendJsonAs(memberEmail, "PATCH", `/api/builder/sites/move-rules/files/${filePath}`, { newPath });
    expect((await moveFile(EDITOR, "pages/team.html", "pages/team.md")).status).toBe(400);
    expect((await moveFile(EDITOR, "pages/team.html", "pages/contact.html")).status).toBe(409);
    expect((await moveFile(EDITOR, "pages/missing.html", "pages/found.html")).status).toBe(404);
    expect((await moveFile(NEWS_CONTRIBUTOR, "pages/news/welcome.md", "pages/news/hello.md")).status).toBe(403);
  });

  it("deletes a file from the draft only", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "delete-site");
    const response = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/delete-site/files/pages/contact.html", { method: "DELETE" });

    expect(response.status).toBe(200);
    expect(await readFileText("delete-site", "pages/contact.html")).toBe(404);
    expect(await readFileText("delete-site", "pages/contact.html", liveVersion)).toBe(DEFAULT_SITE_TEMPLATE_FILES["pages/contact.html"]);
    const deleteByNewsContributor = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/delete-site/files/pages/news/welcome.md", {
      method: "DELETE",
    });
    expect(deleteByNewsContributor.status).toBe(403);
  });
});
