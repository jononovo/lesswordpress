/**
 * Every batch that changes a site's live version, or its file list, counts
 * the change, so the builder can show the site isn't online yet. Changes
 * that wait in the draft count once Publish makes them live.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const EDITOR = "editor@example.org";
const NEWS_CONTRIBUTOR = "news@example.org";
const PNG_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(ADMIN, "admin");
  await builderPlatform.addMember(EDITOR, "editor");
  await builderPlatform.addMember(NEWS_CONTRIBUTOR, "news-contributor");
});

afterAll(() => builderPlatform.dispose());

async function liveVersionChangeCount(siteId: string): Promise<number> {
  return (await builderPlatform.findSite(siteId)).liveVersionChangeCount;
}

describe("counting changes to the live version", () => {
  it("starts a new site at no changes and not online, and lists both counts with every site", async () => {
    await builderPlatform.createSiteAs(ADMIN, "new-count-site");
    const siteResponse = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/new-count-site");
    expect(await siteResponse.json()).toMatchObject({ liveVersionChangeCount: 0, onlineLiveVersionChangeCount: null });
    const listResponse = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites");
    const { items } = await listResponse.json<{ items: { id: string }[] }>();
    expect(items.find((site) => site.id === "new-count-site")).toMatchObject({ liveVersionChangeCount: 0, onlineLiveVersionChangeCount: null });
  });

  it("leaves changes in the draft uncounted until Publish makes them live", async () => {
    await builderPlatform.createSiteAs(ADMIN, "draft-count-site");
    const draftWrites = [
      await builderPlatform.putFileAs(EDITOR, "/api/builder/sites/draft-count-site/files/pages/index.html", "<h1>Draft</h1>"),
      await builderPlatform.sendJsonAs(EDITOR, "PATCH", "/api/builder/sites/draft-count-site/files/pages/index.html", { newPath: "pages/home.html" }),
      await builderPlatform.requestAs(EDITOR, "/api/builder/sites/draft-count-site/files/pages/home.html", { method: "DELETE" }),
      await builderPlatform.putFileAs(EDITOR, "/api/builder/sites/draft-count-site/images/logo.png", PNG_BYTES, { "content-type": "image/png" }),
      await builderPlatform.requestAs(EDITOR, "/api/builder/sites/draft-count-site/images/logo.png", { method: "DELETE" }),
      await builderPlatform.sendJsonAs(EDITOR, "POST", "/api/builder/sites/draft-count-site/news", { title: "Draft news", slug: "draft-news" }),
    ];
    expect(draftWrites.map((draftWrite) => draftWrite.status)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(await liveVersionChangeCount("draft-count-site")).toBe(0);
    await builderPlatform.requestAs(EDITOR, "/api/builder/sites/draft-count-site/draft", { method: "DELETE" });
    expect(await liveVersionChangeCount("draft-count-site")).toBe(0);

    await builderPlatform.putFileAs(EDITOR, "/api/builder/sites/draft-count-site/files/pages/index.html", "<h1>Second draft</h1>");
    await builderPlatform.requestAs(EDITOR, "/api/builder/sites/draft-count-site/publish", { method: "POST" });
    expect(await liveVersionChangeCount("draft-count-site")).toBe(1);
  });

  it("counts each write that goes straight to the live version: a news contributor's, and anyone's on a locked site", async () => {
    await builderPlatform.createSiteAs(ADMIN, "live-count-site");
    await builderPlatform.putFileAs(EDITOR, "/api/builder/sites/live-count-site/files/pages/index.html", "<h1>Draft</h1>");

    const articleSave = await builderPlatform.putFileAs(NEWS_CONTRIBUTOR, "/api/builder/sites/live-count-site/files/pages/news/first.md", "---\ntitle: First\n---\n");
    expect(await articleSave.json()).toEqual({ ok: true, draftVersion: null });
    expect(await liveVersionChangeCount("live-count-site")).toBe(1);
    await builderPlatform.putFileAs(NEWS_CONTRIBUTOR, "/api/builder/sites/live-count-site/images/cover.png", PNG_BYTES, { "content-type": "image/png" });
    expect(await liveVersionChangeCount("live-count-site")).toBe(2);
    await builderPlatform.sendJsonAs(NEWS_CONTRIBUTOR, "POST", "/api/builder/sites/live-count-site/news", { title: "Second", slug: "second" });
    expect(await liveVersionChangeCount("live-count-site")).toBe(3);

    await builderPlatform.requestAs(ADMIN, "/api/builder/sites/live-count-site/lock", { method: "POST" });
    const lockedArticleSave = await builderPlatform.putFileAs(ADMIN, "/api/builder/sites/live-count-site/files/pages/news/locked.md", "---\ntitle: Locked\n---\n");
    expect(lockedArticleSave.status).toBe(200);
    expect(await liveVersionChangeCount("live-count-site")).toBe(4);
    const refusedSave = await builderPlatform.putFileAs(ADMIN, "/api/builder/sites/live-count-site/files/pages/index.html", "<h1>Refused</h1>");
    expect(refusedSave.status).toBe(423);
    expect(await liveVersionChangeCount("live-count-site")).toBe(4);
  });

  it("counts a restore and an upload, but not a backup", async () => {
    const { liveVersion: firstVersion } = await builderPlatform.createSiteAs(ADMIN, "version-count-site");
    await builderPlatform.sendJsonAs(EDITOR, "POST", "/api/builder/sites/version-count-site/versions", { action: "backup" });
    expect(await liveVersionChangeCount("version-count-site")).toBe(0);

    await builderPlatform.requestAs(EDITOR, `/api/builder/sites/version-count-site/versions/${firstVersion}/restore`, { method: "POST" });
    expect(await liveVersionChangeCount("version-count-site")).toBe(1);

    const homePage = new TextEncoder().encode("<h1>Uploaded</h1>");
    const contentHash = await hashSiteFileContent(homePage);
    await builderPlatform.requestAs(ADMIN, `/api/builder/site-file-contents/${contentHash}`, {
      method: "PUT",
      headers: { "content-length": String(homePage.byteLength) },
      body: homePage,
    });
    await builderPlatform.sendJsonAs(ADMIN, "POST", "/api/builder/sites/version-count-site/upload", {
      files: [{ filePath: "pages/index.html", contentHash, size: homePage.byteLength }],
    });
    expect(await liveVersionChangeCount("version-count-site")).toBe(2);
  });
});
