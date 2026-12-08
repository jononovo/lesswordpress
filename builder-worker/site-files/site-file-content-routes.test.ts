import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { DEFAULT_SITE_TEMPLATE_FILES } from "../../site-templates/default-site-template";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";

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

function readContent(memberEmail: string, contentHash: string) {
  return builderPlatform.requestAs(memberEmail, `/api/builder/site-file-contents/${contentHash}`);
}

describe("reading a site file's content by its hash", () => {
  it("answers the bytes to any member, as plain bytes the browser may keep", async () => {
    await builderPlatform.createSiteAs(ADMIN, "contents-read");
    const listResponse = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/contents-read/files");
    const { items } = await listResponse.json<{ items: { path: string; contentHash: string }[] }>();
    const homePage = items.find((item) => item.path === "pages/index.html")!;

    const response = await readContent(NEWS_CONTRIBUTOR, homePage.contentHash);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(DEFAULT_SITE_TEMPLATE_FILES["pages/index.html"]);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "content-type": "application/octet-stream",
      "cache-control": "private, max-age=31536000, immutable",
      "content-security-policy": "sandbox",
      "x-content-type-options": "nosniff",
    });
  });

  it("answers a binary file's bytes as they were saved", async () => {
    await builderPlatform.createSiteAs(ADMIN, "contents-binary");
    const imageBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0x80]);
    await builderPlatform.putFileAs(EDITOR, "/api/builder/sites/contents-binary/files/images/dot.png", imageBytes);

    const response = await readContent(EDITOR, await hashSiteFileContent(imageBytes));

    expect(new Uint8Array(await response.arrayBuffer())).toEqual(imageBytes);
  });

  it("refuses a hash that isn't 64 lowercase hex characters, and answers 404 for content it doesn't have", async () => {
    expect((await readContent(EDITOR, "A".repeat(64))).status).toBe(400);
    expect((await readContent(EDITOR, "a".repeat(63))).status).toBe(400);
    const missing = await readContent(EDITOR, "f".repeat(64));
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Not found" });
  });
});
