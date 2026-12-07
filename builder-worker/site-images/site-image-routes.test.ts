import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";
import { findSiteVersionFile } from "../site-files/site-version-file-records";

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

function uploadImage(memberEmail: string, siteId: string, imageName: string, imageBytes = PNG_BYTES, contentType = "image/png") {
  return builderPlatform.putFileAs(memberEmail, `/api/builder/sites/${siteId}/images/${imageName}`, `images/${imageName}`, imageBytes, {
    "content-type": contentType,
  });
}

describe("a site's images", () => {
  it("uploads an image into the draft and lists it", async () => {
    await builderPlatform.createSiteAs(ADMIN, "images-site");

    const response = await uploadImage(EDITOR, "images-site", "logo.png");

    expect(response.status).toBe(200);
    const { draftVersion } = await response.json<{ path: string; draftVersion: string }>();
    const listResponse = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/images-site/images");
    expect(await listResponse.json()).toEqual({
      items: [{ path: "logo.png", size: PNG_BYTES.byteLength, contentHash: expect.stringMatching(/^[0-9a-f]{32}$/), contentType: "image/png" }],
    });
    expect(await findSiteVersionFile(builderPlatform.database, draftVersion, "images/logo.png")).toBeDefined();
  });

  it("lets a news contributor upload article images on a locked site, straight to the live version", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "locked-images");
    await builderPlatform.requestAs(ADMIN, "/api/builder/sites/locked-images/lock", { method: "POST" });

    const response = await uploadImage(NEWS_CONTRIBUTOR, "locked-images", "news/cover.png");

    expect(await response.json()).toEqual({ path: "news/cover.png", draftVersion: null });
    expect(await findSiteVersionFile(builderPlatform.database, liveVersion, "images/news/cover.png")).toBeDefined();
    const deleteResponse = await builderPlatform.requestAs(ADMIN, "/api/builder/sites/locked-images/images/news/cover.png", { method: "DELETE" });
    expect(deleteResponse.status).toBe(423);
  });

  it("refuses names outside the rules, other file types and images over 8 MB", async () => {
    await builderPlatform.createSiteAs(ADMIN, "image-rules");
    expect((await uploadImage(EDITOR, "image-rules", "sub/folder/logo.png")).status).toBe(400);
    expect((await uploadImage(EDITOR, "image-rules", ".hidden.png")).status).toBe(400);
    expect((await uploadImage(EDITOR, "image-rules", "logo.php")).status).toBe(400);
    expect((await uploadImage(EDITOR, "image-rules", "logo.png", PNG_BYTES, "text/html")).status).toBe(400);
    expect((await uploadImage(EDITOR, "image-rules", "huge.png", new Uint8Array(8 * 1024 * 1024 + 1))).status).toBe(413);
  });

  it("deletes an image for roles with images.delete", async () => {
    await builderPlatform.createSiteAs(ADMIN, "image-delete");
    await uploadImage(EDITOR, "image-delete", "old.png");
    expect((await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/image-delete/images/old.png", { method: "DELETE" })).status).toBe(403);

    const response = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/image-delete/images/old.png", { method: "DELETE" });

    expect(response.status).toBe(200);
    const listResponse = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/image-delete/images");
    expect(await listResponse.json()).toEqual({ items: [] });
  });
});
