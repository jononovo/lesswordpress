import { desc, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { auditLogTable } from "../../database/audit-log-table";
import { submissionsTable } from "../../database/submissions-table";
import { fakeCloudflareApi, testCredentials } from "../../site-publisher/fake-cloudflare-api-for-tests";
import { hashSiteFileContent } from "../../site-publisher/site-file-content-hashes";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";
import { readSiteFileContent } from "../site-files/site-file-contents";
import { listSiteVersionFiles } from "../site-files/site-version-file-records";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const EDITOR = "editor@example.org";
const NEWS_CONTRIBUTOR = "news@example.org";
const CLOUDFLARE_SETTINGS = {
  CLOUDFLARE_ACCOUNT_ID: testCredentials.cloudflareAccountId,
  CLOUDFLARE_API_TOKEN: testCredentials.cloudflareApiToken,
};

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(ADMIN, "admin");
  await builderPlatform.addMember(EDITOR, "editor");
  await builderPlatform.addMember(NEWS_CONTRIBUTOR, "news-contributor");
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => builderPlatform.dispose());

function sendJson(method: string, requestBody: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(requestBody) };
}

async function createSiteFromTemplate(siteId: string, extraFields: Record<string, unknown> = {}) {
  return builderPlatform.requestAs(ADMIN, "/api/builder/sites", sendJson("POST", { id: siteId, displayName: `Site ${siteId}`, ...extraFields }));
}

async function latestAuditEntry() {
  const [auditEntry] = await builderPlatform.database.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(1);
  return auditEntry;
}

/** Uploads a file's content as the browser does before an import, and lists it. */
async function uploadSiteFileContent(memberEmail: string, filePath: string, fileText: string) {
  const fileContent = new TextEncoder().encode(fileText);
  const contentHash = await hashSiteFileContent(fileContent);
  const response = await builderPlatform.requestAs(memberEmail, `/api/builder/site-file-contents/${contentHash}`, {
    method: "PUT",
    headers: { "content-length": String(fileContent.byteLength) },
    body: fileContent,
  });
  return { response, uploadedSiteFile: { filePath, contentHash, size: fileContent.byteLength } };
}

describe("creating a site from the template", () => {
  it("copies site-templates/default/ into the site's first version, named after the site", async () => {
    const response = await createSiteFromTemplate("new-school", { displayName: "New School", domains: ["WWW.New-School.org"] });

    expect(response.status).toBe(201);
    const { id, fileCount } = await response.json<{ id: string; fileCount: number }>();
    expect(id).toBe("new-school");
    const site = await (await builderPlatform.requestAs(EDITOR, "/api/builder/sites/new-school")).json<Record<string, unknown>>();
    expect(site).toMatchObject({ id: "new-school", displayName: "New School", draftVersion: null, domains: ["www.new-school.org"] });

    const siteFiles = await listSiteVersionFiles(builderPlatform.database, String(site.liveVersion));
    expect(siteFiles).toHaveLength(fileCount);
    expect(siteFiles.map((siteFile) => siteFile.filePath)).toEqual(expect.arrayContaining(["config.json", "pages/index.html", "styles.css"]));
    const configFile = siteFiles.find((siteFile) => siteFile.filePath === "config.json")!;
    const configContent = await readSiteFileContent(builderPlatform.builderWorkerEnv.SITE_FILES, configFile.contentHash);
    const configBytes = new Uint8Array(await configContent!.arrayBuffer());
    expect(JSON.parse(new TextDecoder().decode(configBytes))).toMatchObject({ id: "new-school", displayName: "New School" });
    expect(configFile.contentHash).toBe(await hashSiteFileContent(configBytes));

    expect(await latestAuditEntry()).toMatchObject({
      actorEmail: ADMIN,
      action: "site.create",
      siteId: "new-school",
      metadata: { source: "template", fileCount, domains: ["www.new-school.org"] },
    });
  });

  it("refuses a taken id, a taken domain, a bad id, and members without site.manage", async () => {
    await createSiteFromTemplate("taken-site", { domains: ["taken.example.org"] });
    expect((await createSiteFromTemplate("taken-site")).status).toBe(409);
    expect((await createSiteFromTemplate("other-site", { domains: ["taken.example.org"] })).status).toBe(400);
    expect((await createSiteFromTemplate("Not A Slug")).status).toBe(400);
    const editorResponse = await builderPlatform.requestAs(EDITOR, "/api/builder/sites", sendJson("POST", { id: "editor-site", displayName: "Editor" }));
    expect(editorResponse.status).toBe(403);
  });

  it("answers whether an id is free", async () => {
    await createSiteFromTemplate("checked-site");
    const availability = async (siteId: string) =>
      (await builderPlatform.requestAs(NEWS_CONTRIBUTOR, `/api/builder/sites?check=${encodeURIComponent(siteId)}`)).json();
    expect(await availability("checked-site")).toEqual({ available: false, reason: "Already in use." });
    expect(await availability("Checked Site")).toMatchObject({ available: false });
    expect(await availability("free-site")).toEqual({ available: true });
  });

  it("lists every site to every member", async () => {
    await createSiteFromTemplate("listed-site");
    const { items } = await (await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites")).json<{ items: { id: string }[] }>();
    expect(items.map((site) => site.id)).toContain("listed-site");
  });
});

describe("importing a site from uploaded files", () => {
  it("makes a site from files already uploaded, with a warning when there's no home page", async () => {
    const { response: uploadResponse, uploadedSiteFile: aboutPage } = await uploadSiteFileContent(ADMIN, "pages/about.html", "<h1>About</h1>");
    const { uploadedSiteFile: styles } = await uploadSiteFileContent(ADMIN, "styles.css", "body { color: red }");
    expect(uploadResponse.status).toBe(200);

    const response = await builderPlatform.requestAs(
      ADMIN,
      "/api/builder/sites/import",
      sendJson("POST", { id: "imported-site", displayName: "Imported", files: [aboutPage, styles] }),
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: "imported-site",
      fileCount: 2,
      warnings: ["No index.html or index.md file detected. This site might not render."],
    });
    const site = await (await builderPlatform.requestAs(ADMIN, "/api/builder/sites/imported-site")).json<{ liveVersion: string }>();
    expect(await listSiteVersionFiles(builderPlatform.database, site.liveVersion)).toEqual([aboutPage, styles]);
  });

  it("refuses uploads from members without site.manage, and file lists with bad or repeated paths", async () => {
    const { response: editorUpload, uploadedSiteFile } = await uploadSiteFileContent(EDITOR, "pages/index.html", "<h1>Hi</h1>");
    expect(editorUpload.status).toBe(403);
    const importFiles = (files: unknown[]) =>
      builderPlatform.requestAs(ADMIN, "/api/builder/sites/import", sendJson("POST", { id: "bad-import", displayName: "Bad", files }));
    expect((await importFiles([uploadedSiteFile, uploadedSiteFile])).status).toBe(400);
    expect((await importFiles([{ ...uploadedSiteFile, filePath: "../escape.html" }])).status).toBe(400);
    expect((await importFiles([{ ...uploadedSiteFile, filePath: "pages/script.php" }])).status).toBe(400);
    expect((await importFiles([])).status).toBe(400);
  });
});

describe("locking a site", () => {
  it("locks and unlocks for roles with site.lock, once", async () => {
    await createSiteFromTemplate("lockable-site");
    const lockResponse = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/lockable-site/lock", { method: "POST" });
    expect(await lockResponse.json()).toEqual({ ok: true, locked: true });
    const lockedSite = await (await builderPlatform.requestAs(EDITOR, "/api/builder/sites/lockable-site")).json<{ lockedAt: string | null }>();
    expect(lockedSite.lockedAt).not.toBeNull();
    expect(await latestAuditEntry()).toMatchObject({ action: "site.lock", siteId: "lockable-site" });

    await builderPlatform.requestAs(EDITOR, "/api/builder/sites/lockable-site/lock", { method: "POST" });
    expect(await latestAuditEntry()).toMatchObject({ action: "site.lock" });

    expect((await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/lockable-site/lock", { method: "DELETE" })).status).toBe(403);
    const unlockResponse = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/lockable-site/lock", { method: "DELETE" });
    expect(await unlockResponse.json()).toEqual({ ok: true, locked: false });
    expect(await latestAuditEntry()).toMatchObject({ action: "site.unlock", siteId: "lockable-site" });
  });

  it("refuses a change a browser sends from another site", async () => {
    await createSiteFromTemplate("cross-site-lock");
    const crossSiteLock = await builderPlatform.requestAs(EDITOR, "/api/builder/sites/cross-site-lock/lock", {
      method: "POST",
      headers: { origin: "https://elsewhere.example" },
    });
    expect(crossSiteLock.status).toBe(403);
    expect((await builderPlatform.findSite("cross-site-lock")).lockedAt).toBeNull();
  });
});

describe("deleting a site", () => {
  it("takes the published site offline, then deletes the site and keeps its submissions", async () => {
    await createSiteFromTemplate("doomed-site", { domains: ["doomed.example.org"] });
    await builderPlatform.database.insert(submissionsTable).values({
      id: "doomed-submission",
      siteId: "doomed-site",
      formType: "contact",
      payload: { message: "Hello" },
    });
    const recordedCalls = fakeCloudflareApi((apiCall) =>
      apiCall.method === "GET" ? { result: [{ id: "domain-1", hostname: "doomed.example.org" }] } : { result: null },
    );

    const response = await builderPlatform.requestAs(ADMIN, "/api/builder/sites/doomed-site", { method: "DELETE" }, CLOUDFLARE_SETTINGS);

    expect(response.status).toBe(204);
    expect(recordedCalls.map((apiCall) => `${apiCall.method} ${apiCall.url.pathname}${apiCall.url.search}`)).toEqual([
      "GET /client/v4/accounts/test-account/workers/domains?service=lesswordpress-site-doomed-site&hostname=doomed.example.org",
      "DELETE /client/v4/accounts/test-account/workers/domains/domain-1",
      "DELETE /client/v4/accounts/test-account/workers/scripts/lesswordpress-site-doomed-site?force=true",
    ]);
    expect((await builderPlatform.requestAs(ADMIN, "/api/builder/sites/doomed-site")).status).toBe(404);
    const [submission] = await builderPlatform.database.select().from(submissionsTable).where(eq(submissionsTable.id, "doomed-submission"));
    expect(submission?.siteId).toBeNull();
    expect(await latestAuditEntry()).toMatchObject({ action: "site.delete", siteId: null, target: "doomed-site" });
  });

  it("refuses to delete a locked site, or for members without site.manage", async () => {
    await createSiteFromTemplate("kept-site");
    expect((await builderPlatform.requestAs(EDITOR, "/api/builder/sites/kept-site", { method: "DELETE" })).status).toBe(403);
    await builderPlatform.requestAs(ADMIN, "/api/builder/sites/kept-site/lock", { method: "POST" });
    expect((await builderPlatform.requestAs(ADMIN, "/api/builder/sites/kept-site", { method: "DELETE" })).status).toBe(423);
  });
});
