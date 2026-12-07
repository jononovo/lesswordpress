import { desc } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { auditLogTable } from "../../database/audit-log-table";
import { hashPublishedSiteAsset } from "../../site-publisher/published-site-assets-upload";
import { DEFAULT_SITE_TEMPLATE_FILES } from "../../site-templates/default-site-template";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";
import { listSiteVersionFiles } from "../site-files/site-version-file-records";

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

async function saveIntoDraft(siteId: string, filePath: string, fileText: string): Promise<string> {
  const response = await builderPlatform.putFileAs(EDITOR, `/api/builder/sites/${siteId}/files/${filePath}`, filePath, fileText);
  return (await response.json<{ draftVersion: string }>()).draftVersion;
}

async function fileTextIn(versionId: string, filePath: string, siteId: string) {
  const response = await builderPlatform.requestAs(EDITOR, `/api/builder/sites/${siteId}/files/${filePath}?version=${versionId}`);
  return response.status === 200 ? response.text() : response.status;
}

async function listVersions(siteId: string) {
  const response = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, `/api/builder/sites/${siteId}/versions`);
  return response.json<{ versions: { id: string; kind: string; createdBy: string }[]; liveVersion: string; draftVersion: string | null }>();
}

describe("publishing and discarding the draft", () => {
  it("publish makes the draft the live version", async () => {
    await builderPlatform.createSiteAs(ADMIN, "publish-site");
    const draftVersion = await saveIntoDraft("publish-site", "pages/index.html", "<h1>Draft</h1>");

    const response = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/publish-site/publish", { method: "POST" });

    expect(await response.json()).toEqual({ ok: true, liveVersion: draftVersion });
    const versionList = await listVersions("publish-site");
    expect(versionList).toMatchObject({ liveVersion: draftVersion, draftVersion: null });
    expect(versionList.versions.find((siteVersion) => siteVersion.id === draftVersion)?.kind).toBe("publish");
    expect(await fileTextIn(draftVersion, "pages/index.html", "publish-site")).toBe("<h1>Draft</h1>");
  });

  it("refuses publish without a draft, for a news contributor, and on a locked site", async () => {
    await builderPlatform.createSiteAs(ADMIN, "publish-rules");
    expect((await builderPlatform.requestAs(EDITOR, "/api/builder/sites/publish-rules/publish", { method: "POST" })).status).toBe(409);
    await saveIntoDraft("publish-rules", "pages/index.html", "<h1>Draft</h1>");
    expect((await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/publish-rules/publish", { method: "POST" })).status).toBe(403);
    await builderPlatform.requestAs(ADMIN, "/api/builder/sites/publish-rules/lock", { method: "POST" });
    expect((await builderPlatform.requestAs(ADMIN, "/api/builder/sites/publish-rules/publish", { method: "POST" })).status).toBe(403);
  });

  it("discard deletes the draft and leaves the live version", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "discard-site");
    const draftVersion = await saveIntoDraft("discard-site", "pages/index.html", "<h1>Draft</h1>");

    const response = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/discard-site/draft", { method: "DELETE" });

    expect(response.status).toBe(204);
    const versionList = await listVersions("discard-site");
    expect(versionList).toMatchObject({ liveVersion, draftVersion: null });
    expect(versionList.versions.map((siteVersion) => siteVersion.id)).not.toContain(draftVersion);
    expect(await listSiteVersionFiles(builderPlatform.database, draftVersion)).toEqual([]);
    const [discardEntry] = await builderPlatform.database.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(1);
    expect(discardEntry).toMatchObject({ action: "version.discard", target: draftVersion });
    expect((await builderPlatform.requestAs(EDITOR, "/api/builder/sites/discard-site/draft", { method: "DELETE" })).status).toBe(409);
  });
});

describe("versions", () => {
  it("saves a backup of the live version", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "backup-site");
    await saveIntoDraft("backup-site", "pages/index.html", "<h1>Draft</h1>");

    const response = await builderPlatform.sendJsonAs(EDITOR, "POST", "/api/builder/sites/backup-site/versions", { action: "backup" });

    const { version: backupVersion } = await response.json<{ version: string }>();
    expect(await listSiteVersionFiles(builderPlatform.database, backupVersion)).toEqual(
      await listSiteVersionFiles(builderPlatform.database, liveVersion),
    );
    const versionList = await listVersions("backup-site");
    expect(versionList.versions.find((siteVersion) => siteVersion.id === backupVersion)).toMatchObject({ kind: "backup", createdBy: EDITOR });
    const [backupEntry] = await builderPlatform.database.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(1);
    expect(backupEntry).toMatchObject({
      action: "version.create",
      target: backupVersion,
      metadata: { fromVersion: liveVersion, files: Object.keys(DEFAULT_SITE_TEMPLATE_FILES).length },
    });
    const newsResponse = await builderPlatform.sendJsonAs(NEWS_CONTRIBUTOR, "POST", "/api/builder/sites/backup-site/versions", { action: "backup" });
    expect(newsResponse.status).toBe(403);
  });

  it("restores an older version as a new live version and discards the open draft", async () => {
    const { liveVersion: firstVersion } = await builderPlatform.createSiteAs(ADMIN, "restore-site");
    await saveIntoDraft("restore-site", "pages/index.html", "<h1>Second</h1>");
    await builderPlatform.requestAs(EDITOR, "/api/builder/sites/restore-site/publish", { method: "POST" });
    const openDraft = await saveIntoDraft("restore-site", "pages/index.html", "<h1>Third</h1>");

    const response = await builderPlatform.requestAs(EDITOR, `/api/builder/sites/restore-site/versions/${firstVersion}/restore`, { method: "POST" });

    const { liveVersion } = await response.json<{ liveVersion: string }>();
    expect(liveVersion).not.toBe(firstVersion);
    const versionList = await listVersions("restore-site");
    expect(versionList).toMatchObject({ liveVersion, draftVersion: null });
    expect(versionList.versions.find((siteVersion) => siteVersion.id === liveVersion)?.kind).toBe("restore");
    expect(versionList.versions.map((siteVersion) => siteVersion.id)).not.toContain(openDraft);
    expect(await fileTextIn(liveVersion, "pages/index.html", "restore-site")).toBe(DEFAULT_SITE_TEMPLATE_FILES["pages/index.html"]);
    expect(await listSiteVersionFiles(builderPlatform.database, firstVersion)).toEqual(
      await listSiteVersionFiles(builderPlatform.database, liveVersion),
    );
  });

  it("refuses to restore a version the site doesn't have, for a news contributor, or on a locked site", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "restore-rules");
    const restoreVersion = (memberEmail: string, versionId: string) =>
      builderPlatform.requestAs(memberEmail, `/api/builder/sites/restore-rules/versions/${versionId}/restore`, { method: "POST" });
    expect((await restoreVersion(EDITOR, "version-not-here")).status).toBe(400);
    expect((await restoreVersion(NEWS_CONTRIBUTOR, liveVersion)).status).toBe(403);
    await builderPlatform.requestAs(ADMIN, "/api/builder/sites/restore-rules/lock", { method: "POST" });
    expect((await restoreVersion(ADMIN, liveVersion)).status).toBe(423);
  });

  it("makes uploaded files the live version and discards the open draft", async () => {
    await builderPlatform.createSiteAs(ADMIN, "upload-site");
    const openDraft = await saveIntoDraft("upload-site", "pages/index.html", "<h1>Draft</h1>");
    const homePage = new TextEncoder().encode("<h1>Uploaded</h1>");
    const contentHash = await hashPublishedSiteAsset(homePage, "pages/index.html");
    await builderPlatform.requestAs(ADMIN, `/api/builder/site-file-contents/${contentHash}`, {
      method: "PUT",
      headers: { "content-length": String(homePage.byteLength) },
      body: homePage,
    });

    const response = await builderPlatform.sendJsonAs(ADMIN, "POST", "/api/builder/sites/upload-site/upload", {
      files: [{ filePath: "pages/index.html", contentHash, size: homePage.byteLength }],
    });

    const { version: uploadedVersion, files } = await response.json<{ version: string; files: number }>();
    expect(files).toBe(1);
    const versionList = await listVersions("upload-site");
    expect(versionList).toMatchObject({ liveVersion: uploadedVersion, draftVersion: null });
    expect(versionList.versions.find((siteVersion) => siteVersion.id === uploadedVersion)?.kind).toBe("import");
    expect(versionList.versions.map((siteVersion) => siteVersion.id)).not.toContain(openDraft);
    expect(await fileTextIn(uploadedVersion, "pages/index.html", "upload-site")).toBe("<h1>Uploaded</h1>");
    const editorResponse = await builderPlatform.sendJsonAs(EDITOR, "POST", "/api/builder/sites/upload-site/upload", {
      files: [{ filePath: "pages/index.html", contentHash, size: homePage.byteLength }],
    });
    expect(editorResponse.status).toBe(403);
  });
});
