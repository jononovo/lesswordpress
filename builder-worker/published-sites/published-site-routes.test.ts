import { desc } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { auditLogTable } from "../../database/audit-log-table";
import { fakeCloudflareApi, testCredentials, type RecordedCloudflareApiCall } from "../../site-publisher/fake-cloudflare-api-for-tests";
import { PUBLISHED_SITE_WORKER_MODULE_CODE } from "../../site-publisher/published-site-worker-module-code";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const EDITOR = "editor@example.org";
const NEWS_CONTRIBUTOR = "news@example.org";
const PUBLISHING_SETTINGS = {
  CLOUDFLARE_ACCOUNT_ID: testCredentials.cloudflareAccountId,
  CLOUDFLARE_API_TOKEN: testCredentials.cloudflareApiToken,
  TURNSTILE_SECRET_KEY: "turnstile-secret",
};
const CLOUDFLARE_VERSION_ID = "0123abcd-0000-4000-8000-000000000000";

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

function publishRequest(memberEmail: string, siteId: string, publishStep: string, requestInit: RequestInit, envOverrides = PUBLISHING_SETTINGS) {
  return builderPlatform.requestAs(memberEmail, `/api/builder/sites/${siteId}/published-site/${publishStep}`, requestInit, envOverrides);
}

function sendJson(requestBody: unknown): RequestInit {
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(requestBody) };
}

/** A Cloudflare account where the site's Worker exists (or not yet), with example.org as a zone. */
function answerForAccount(publishedSiteWorkerExists: boolean) {
  return (apiCall: RecordedCloudflareApiCall) => {
    const { pathname } = apiCall.url;
    if (pathname.endsWith("/assets-upload-session")) return { result: { jwt: "upload-token", buckets: [["needed-hash"]] } };
    if (pathname.endsWith("/workers/assets/upload")) return { httpStatus: 201, result: { jwt: "completion-token" } };
    if (pathname.endsWith("/d1/database/lesswordpress")) return { result: { uuid: "d1-database-id" } };
    if (pathname.endsWith("/versions")) return { result: { id: CLOUDFLARE_VERSION_ID } };
    if (pathname.includes("/workers/workers/")) {
      return publishedSiteWorkerExists
        ? { result: { subdomain: { preview_url_suffix: "-lesswordpress-site.owner.workers.dev" } } }
        : { httpStatus: 404, errors: [{ code: 10007, message: "workers.api.error.script_not_found" }] };
    }
    if (pathname.endsWith("/workers/domains") && apiCall.method === "GET") return { result: [] };
    if (pathname === "/client/v4/zones") return { result: [{ id: "zone-1" }] };
    return { result: {} };
  };
}

describe("publishing a site from the builder", () => {
  it("opens Cloudflare's upload session with the browser's manifest and answers what it needs", async () => {
    await builderPlatform.createSiteAs(ADMIN, "session-site");
    const recordedCalls = fakeCloudflareApi(answerForAccount(true));
    const manifest = { "/index.html": { hash: "a".repeat(32), size: 120 }, "/images/logo.png": { hash: "b".repeat(32), size: 4 } };

    const response = await publishRequest(EDITOR, "session-site", "assets-upload-session", sendJson({ manifest }));

    expect(await response.json()).toEqual({ uploadToken: "upload-token", buckets: [["needed-hash"]] });
    expect(recordedCalls[0]?.url.pathname).toBe(
      "/client/v4/accounts/test-account/workers/scripts/lesswordpress-site-session-site/assets-upload-session",
    );
    expect(recordedCalls[0]?.jsonBody).toEqual({ manifest });
  });

  it("passes a bucket on to Cloudflare unread, with the upload token", async () => {
    await builderPlatform.createSiteAs(ADMIN, "bucket-site");
    const recordedCalls = fakeCloudflareApi(answerForAccount(true));
    const bucketForm = new FormData();
    bucketForm.append("needed-hash", new File([btoa("<h1>Home</h1>")], "needed-hash", { type: "text/html; charset=utf-8" }), "needed-hash");
    const bucketRequest = new Request("http://localhost/", { method: "POST", body: bucketForm });

    const response = await publishRequest(EDITOR, "bucket-site", "assets-upload", {
      method: "POST",
      headers: { "content-type": bucketRequest.headers.get("content-type")!, "x-assets-upload-token": "upload-token" },
      body: await bucketRequest.arrayBuffer(),
    });

    expect(await response.json()).toEqual({ completionToken: "completion-token" });
    const [uploadCall] = recordedCalls;
    expect(uploadCall?.url.search).toBe("?base64=true");
    expect(uploadCall?.authorization).toBe("Bearer upload-token");
    expect(await (uploadCall?.formBody?.get("needed-hash") as File).text()).toBe(btoa("<h1>Home</h1>"));
  });

  it("puts the live version online with the email settings as bindings, and attaches the site's domains", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "live-site");
    await builderPlatform.sendJsonAs(ADMIN, "POST", "/api/builder/sites/live-site/domains", { hostname: "www.example.org" });
    await builderPlatform.sendJsonAs(ADMIN, "PUT", "/api/builder/master-files/_platform/email-config.json", {
      content: JSON.stringify({
        fromEmail: "forms@example.org",
        recipients: { default: "office@example.org", bySite: { "live-site": "head@example.org" } },
      }),
    });
    const recordedCalls = fakeCloudflareApi(answerForAccount(true));

    const response = await publishRequest(
      EDITOR,
      "live-site",
      "versions",
      sendJson({
        siteVersion: liveVersion,
        assetsCompletionToken: "completion-token",
        redirectsFileContent: "/old /new 308\n",
        makeLive: true,
        liveVersionChangeCount: 0,
      }),
    );

    expect(await response.json()).toEqual({
      publishedSiteWorkerName: "lesswordpress-site-live-site",
      versionId: CLOUDFLARE_VERSION_ID,
      previewLink: "https://0123abcd-lesswordpress-site.owner.workers.dev",
      isLive: true,
      siteHostnames: ["www.example.org"],
    });
    const versionCall = recordedCalls.find((apiCall) => apiCall.url.pathname.endsWith("/versions"))!;
    const versionMetadata = JSON.parse(await (versionCall.formBody?.get("metadata") as File).text());
    expect(versionMetadata.assets).toMatchObject({ jwt: "completion-token", config: { _redirects: "/old /new 308\n" } });
    expect(versionMetadata.bindings).toEqual(
      expect.arrayContaining([
        { type: "plain_text", name: "SITE_ID", text: "live-site" },
        { type: "plain_text", name: "SITE_DISPLAY_NAME", text: "Site live-site" },
        { type: "plain_text", name: "FORM_NOTIFICATION_TO", text: "head@example.org" },
        { type: "plain_text", name: "FORM_NOTIFICATION_FROM", text: "forms@example.org" },
        { type: "secret_text", name: "TURNSTILE_SECRET_KEY", text: "turnstile-secret" },
        { type: "secret_text", name: "IP_HASH_SALT", text: "test-ip-hash-salt" },
      ]),
    );
    expect(await (versionCall.formBody?.get("published-site-worker.js") as File).text()).toBe(PUBLISHED_SITE_WORKER_MODULE_CODE);
    expect(recordedCalls.find((apiCall) => apiCall.url.pathname.endsWith("/deployments"))?.jsonBody.versions).toEqual([
      { version_id: CLOUDFLARE_VERSION_ID, percentage: 100 },
    ]);
    expect(recordedCalls.find((apiCall) => apiCall.method === "PUT" && apiCall.url.pathname.endsWith("/workers/domains"))?.jsonBody).toMatchObject({
      hostname: "www.example.org",
      service: "lesswordpress-site-live-site",
    });
    const [deployEntry] = await builderPlatform.database.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(1);
    expect(deployEntry).toMatchObject({ action: "published-site.deploy", target: liveVersion, metadata: { cloudflareVersionId: CLOUDFLARE_VERSION_ID } });
  });

  it("puts only the live version online", async () => {
    await builderPlatform.createSiteAs(ADMIN, "draft-online");
    const saveResponse = await builderPlatform.putFileAs(EDITOR, "/api/builder/sites/draft-online/files/pages/index.html", "<h1>Draft</h1>");
    const { draftVersion } = await saveResponse.json<{ draftVersion: string }>();
    fakeCloudflareApi(answerForAccount(true));
    const response = await publishRequest(
      EDITOR,
      "draft-online",
      "versions",
      sendJson({ siteVersion: draftVersion, assetsCompletionToken: "t", makeLive: true, liveVersionChangeCount: 0 }),
    );
    expect(response.status).toBe(409);
  });

  it("shares a preview of the draft without putting it online", async () => {
    await builderPlatform.createSiteAs(ADMIN, "preview-site");
    const saveResponse = await builderPlatform.putFileAs(EDITOR, "/api/builder/sites/preview-site/files/pages/index.html", "<h1>Draft</h1>");
    const { draftVersion } = await saveResponse.json<{ draftVersion: string }>();
    const recordedCalls = fakeCloudflareApi(answerForAccount(true));

    const response = await publishRequest(EDITOR, "preview-site", "versions", sendJson({ siteVersion: draftVersion, assetsCompletionToken: "t", makeLive: false }));

    expect(await response.json()).toMatchObject({ isLive: false, previewLink: "https://0123abcd-lesswordpress-site.owner.workers.dev" });
    expect(recordedCalls.filter((apiCall) => apiCall.url.pathname.endsWith("/deployments"))).toEqual([]);
    const [previewEntry] = await builderPlatform.database.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(1);
    expect(previewEntry).toMatchObject({ action: "published-site.preview", target: draftVersion });
  });

  it("refuses a preview before the site's first publish, which goes live", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "unpublished-preview");
    fakeCloudflareApi(answerForAccount(false));
    const response = await publishRequest(EDITOR, "unpublished-preview", "versions", sendJson({ siteVersion: liveVersion, assetsCompletionToken: "t", makeLive: false }));
    expect(response.status).toBe(409);
  });

  it("needs version.publish and the Cloudflare settings, but not an unlocked site", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "publish-gates");
    fakeCloudflareApi(answerForAccount(true));
    const versionBody = sendJson({ siteVersion: liveVersion, assetsCompletionToken: "t", makeLive: true, liveVersionChangeCount: 0 });
    expect((await publishRequest(NEWS_CONTRIBUTOR, "publish-gates", "versions", versionBody)).status).toBe(403);
    expect((await publishRequest(EDITOR, "publish-gates", "versions", versionBody, { ...PUBLISHING_SETTINGS, CLOUDFLARE_API_TOKEN: "" })).status).toBe(503);
    await builderPlatform.requestAs(ADMIN, "/api/builder/sites/publish-gates/lock", { method: "POST" });
    expect((await publishRequest(EDITOR, "publish-gates", "versions", versionBody)).status).toBe(200);
  });

  it("records the change count the browser built the live version from as online, after the deploy", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "online-site");
    expect(await builderPlatform.findSite("online-site")).toMatchObject({ liveVersionChangeCount: 0, onlineLiveVersionChangeCount: null });
    await builderPlatform.sendJsonAs(NEWS_CONTRIBUTOR, "POST", "/api/builder/sites/online-site/news", { title: "Open day", slug: "open-day" });
    fakeCloudflareApi(answerForAccount(true));
    const putOnline = (liveVersionChangeCount: number) =>
      publishRequest(EDITOR, "online-site", "versions", sendJson({ siteVersion: liveVersion, assetsCompletionToken: "t", makeLive: true, liveVersionChangeCount }));

    expect((await putOnline(1)).status).toBe(200);
    expect(await builderPlatform.findSite("online-site")).toMatchObject({ liveVersionChangeCount: 1, onlineLiveVersionChangeCount: 1 });

    // A slower upload of the version before the article deploys last, so that is what's online.
    expect((await putOnline(0)).status).toBe(200);
    expect(await builderPlatform.findSite("online-site")).toMatchObject({ liveVersionChangeCount: 1, onlineLiveVersionChangeCount: 0 });
    const siteRecord = await (await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/sites/online-site")).json();
    expect(siteRecord).toMatchObject({ liveVersionChangeCount: 1, onlineLiveVersionChangeCount: 0 });
  });

  it("refuses a change count ahead of the site's, and records nothing for a preview or a failed deploy", async () => {
    const { liveVersion } = await builderPlatform.createSiteAs(ADMIN, "not-online-site");
    fakeCloudflareApi(answerForAccount(true));
    const aheadResponse = await publishRequest(
      EDITOR,
      "not-online-site",
      "versions",
      sendJson({ siteVersion: liveVersion, assetsCompletionToken: "t", makeLive: true, liveVersionChangeCount: 1 }),
    );
    expect(aheadResponse.status).toBe(409);
    expect(await aheadResponse.json()).toEqual({ error: "The live version has had 0 changes, not 1." });
    const previewResponse = await publishRequest(EDITOR, "not-online-site", "versions", sendJson({ siteVersion: liveVersion, assetsCompletionToken: "t", makeLive: false }));
    expect(previewResponse.status).toBe(200);

    vi.restoreAllMocks();
    fakeCloudflareApi((apiCall) =>
      apiCall.url.pathname.endsWith("/deployments") ? { httpStatus: 500, errors: [{ code: 10013, message: "deploy failed" }] } : answerForAccount(true)(apiCall),
    );
    const failedResponse = await publishRequest(
      EDITOR,
      "not-online-site",
      "versions",
      sendJson({ siteVersion: liveVersion, assetsCompletionToken: "t", makeLive: true, liveVersionChangeCount: 0 }),
    );
    expect(failedResponse.status).toBe(502);
    expect(await builderPlatform.findSite("not-online-site")).toMatchObject({ liveVersionChangeCount: 0, onlineLiveVersionChangeCount: null });
  });

  it("answers the Turnstile site key forms are built with, and no workers.dev subdomain without the Cloudflare settings", async () => {
    const response = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/published-site-settings", {}, { TURNSTILE_SITE_KEY: "turnstile-site-key" });
    expect(await response.json()).toEqual({ turnstileSiteKey: "turnstile-site-key", workersDevSubdomain: null });
  });

  it("answers the account's workers.dev subdomain, or null when the account has none or Cloudflare refuses", async () => {
    const recordedCalls = fakeCloudflareApi(() => ({ result: { subdomain: "owner" } }));
    const response = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/published-site-settings", {}, PUBLISHING_SETTINGS);
    expect(await response.json()).toEqual({ turnstileSiteKey: null, workersDevSubdomain: "owner" });
    expect(recordedCalls.map((apiCall) => apiCall.url.pathname)).toEqual(["/client/v4/accounts/test-account/workers/subdomain"]);

    vi.restoreAllMocks();
    fakeCloudflareApi(() => ({ httpStatus: 404, errors: [{ code: 10007, message: "workers.api.error.subdomain_not_found" }] }));
    const noSubdomainResponse = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/published-site-settings", {}, PUBLISHING_SETTINGS);
    expect(await noSubdomainResponse.json()).toEqual({ turnstileSiteKey: null, workersDevSubdomain: null });

    vi.restoreAllMocks();
    fakeCloudflareApi(() => ({ httpStatus: 403, errors: [{ code: 10000, message: "Authentication error" }] }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const refusedResponse = await builderPlatform.requestAs(NEWS_CONTRIBUTOR, "/api/builder/published-site-settings", {}, PUBLISHING_SETTINGS);
    expect(refusedResponse.status).toBe(200);
    expect(await refusedResponse.json()).toEqual({ turnstileSiteKey: null, workersDevSubdomain: null });
  });
});
