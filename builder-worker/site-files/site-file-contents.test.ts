import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { startBuilderPlatformForTests } from "../builder-platform-for-tests";
import { readSiteFileContent, storeSiteFileContent } from "./site-file-contents";

let builderPlatform: Awaited<ReturnType<typeof startBuilderPlatformForTests>>;

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
});

afterAll(() => builderPlatform.dispose());

describe("site file contents in R2", () => {
  it("stores a content once under its hash and reads it back", async () => {
    const siteFiles = builderPlatform.builderWorkerEnv.SITE_FILES;
    const contentHash = await hashSiteFileContent(new TextEncoder().encode("<h1>First</h1>"));

    await storeSiteFileContent(siteFiles, contentHash, new Response("<h1>First</h1>").body!);
    await storeSiteFileContent(siteFiles, contentHash, "<h1>Not written again</h1>");

    expect(await (await readSiteFileContent(siteFiles, contentHash))?.text()).toBe("<h1>First</h1>");
    expect(await readSiteFileContent(siteFiles, "e".repeat(64))).toBeNull();
  });

  it("refuses content that doesn't match its hash, and stores nothing", async () => {
    const siteFiles = builderPlatform.builderWorkerEnv.SITE_FILES;
    const otherContentHash = await hashSiteFileContent(new TextEncoder().encode("<h1>Other</h1>"));

    await expect(storeSiteFileContent(siteFiles, otherContentHash, "<h1>Sent</h1>")).rejects.toMatchObject({ status: 400 });
    expect(await readSiteFileContent(siteFiles, otherContentHash)).toBeNull();
  });
});
