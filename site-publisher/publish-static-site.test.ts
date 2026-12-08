import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeCloudflareApi, testCredentials, type RecordedCloudflareApiCall } from "./fake-cloudflare-api-for-tests";
import { publishStaticSite, publishedSiteWorkerBindings, type StaticSitePublication } from "./publish-static-site";
import { preparePublishedSiteFiles } from "./published-site-files";
import { PUBLISHED_SITE_WORKER_WRANGLER_CONFIG } from "./published-site-worker-config";
import { publishedSiteWorkerNameForSite } from "./published-site-worker-name";
import { createPublishedSiteSitemap } from "./published-site-sitemap";
import { hashSiteFileContent } from "./site-file-content-hashes";

afterEach(() => {
  vi.restoreAllMocks();
});

const codejikaPublication: StaticSitePublication = {
  siteId: "codejika",
  siteDisplayName: "CodeJIKA",
  staticSiteFiles: new Map<string, string | Uint8Array>([
    ["index.html", "<h1>Home</h1>"],
    ["about.html", "<h1>About</h1>"],
    ["404.html", "<h1>Not found</h1>"],
    ["_redirects", "/old /about 308\n"],
  ]),
  installSettings: {
    ipHashSalt: "ip-hash-salt",
    turnstileSecretKey: undefined,
    formNotificationFrom: "forms@codejika.com",
    formNotificationTo: "owner@example.org",
    formNotificationSubject: undefined,
  },
  publishedSiteWorkerModuleCode: "export default {}",
  makeLive: false,
  siteHostname: undefined,
};

/** A Cloudflare account where the site's Worker exists, with `attachedHostnames` on it. */
function answerForExistingSite(attachedHostnames: string[]) {
  return (apiCall: RecordedCloudflareApiCall) => {
    const { pathname } = apiCall.url;
    if (pathname.endsWith("/workers/domains") && apiCall.method === "GET") {
      return { result: attachedHostnames.map((hostname) => ({ hostname })) };
    }
    if (pathname.endsWith("/d1/database/lesswordpress")) return { result: { uuid: "d1-database-id", name: "lesswordpress" } };
    if (pathname.endsWith("/assets-upload-session")) return { result: { jwt: "completion-token", buckets: [] } };
    if (pathname.endsWith("/versions")) return { result: { id: "0123abcd-0000-4000-8000-000000000000" } };
    if (pathname.includes("/workers/workers/")) {
      return { result: { subdomain: { preview_url_suffix: "-lesswordpress-site-codejika.owner.workers.dev" } } };
    }
    if (pathname === "/client/v4/zones") return { result: [{ id: "zone-123" }] };
    return { result: {} };
  };
}

function callsTo(recordedCalls: RecordedCloudflareApiCall[], method: string, pathEnding: string) {
  return recordedCalls.filter((apiCall) => apiCall.method === method && apiCall.url.pathname.endsWith(pathEnding));
}

describe("publishing a built site", () => {
  it("uploads a preview version, with redirects as a setting and a sitemap for the site's domain", async () => {
    const recordedCalls = fakeCloudflareApi(answerForExistingSite(["codejika.com"]));

    const publication = await publishStaticSite(testCredentials, codejikaPublication);

    expect(publication).toEqual({
      publishedSiteWorkerName: "lesswordpress-site-codejika",
      versionId: "0123abcd-0000-4000-8000-000000000000",
      previewLink: "https://0123abcd-lesswordpress-site-codejika.owner.workers.dev",
      isLive: false,
      siteHostnames: ["codejika.com"],
    });
    const [sessionCall] = callsTo(recordedCalls, "POST", "/assets-upload-session");
    expect(Object.keys(sessionCall?.jsonBody.manifest).sort()).toEqual(["/404.html", "/about.html", "/index.html", "/sitemap.xml"]);
    const [versionCall] = callsTo(recordedCalls, "POST", "/versions");
    const versionMetadata = JSON.parse(await (versionCall?.formBody?.get("metadata") as File).text());
    expect(versionMetadata.assets.config._redirects).toBe("/old /about 308\n");
    expect(versionMetadata.annotations).toEqual({ "workers/message": "Preview" });
    expect(versionMetadata.bindings).toContainEqual({ type: "d1", name: "DB", database_id: "d1-database-id" });
    expect(callsTo(recordedCalls, "POST", "/deployments")).toEqual([]);
  });

  it("makes the version live on publish and attaches a new domain", async () => {
    const recordedCalls = fakeCloudflareApi(answerForExistingSite([]));

    const publication = await publishStaticSite(testCredentials, {
      ...codejikaPublication,
      makeLive: true,
      siteHostname: "www.codejika.com",
    });

    expect(publication.isLive).toBe(true);
    expect(callsTo(recordedCalls, "POST", "/deployments")[0]?.jsonBody.versions).toEqual([
      { version_id: "0123abcd-0000-4000-8000-000000000000", percentage: 100 },
    ]);
    expect(callsTo(recordedCalls, "PUT", "/workers/domains")[0]?.jsonBody).toMatchObject({
      hostname: "www.codejika.com",
      service: "lesswordpress-site-codejika",
    });
  });

  it("leaves the sitemap out while the site has no domain", async () => {
    const recordedCalls = fakeCloudflareApi(answerForExistingSite([]));
    await publishStaticSite(testCredentials, codejikaPublication);
    const [sessionCall] = callsTo(recordedCalls, "POST", "/assets-upload-session");
    expect(sessionCall?.jsonBody.manifest).not.toHaveProperty("/sitemap.xml");
  });

  it("refuses a site id that can't become a Worker name", () => {
    expect(publishedSiteWorkerNameForSite("codejika-com")).toBe("lesswordpress-site-codejika-com");
    expect(() => publishedSiteWorkerNameForSite("Code JIKA")).toThrow(/lowercase letters and digits/);
  });

  it("gives the site's Worker every binding the published-site script reads", () => {
    const bindingNamesTheScriptReads = [
      ...PUBLISHED_SITE_WORKER_WRANGLER_CONFIG.d1_databases.map((d1Database) => d1Database.binding),
      ...PUBLISHED_SITE_WORKER_WRANGLER_CONFIG.send_email.map((sendEmail) => sendEmail.name),
      ...Object.keys(PUBLISHED_SITE_WORKER_WRANGLER_CONFIG.vars),
    ];
    expect(publishedSiteWorkerBindings(codejikaPublication, "d1-database-id").map((binding) => binding.name).sort()).toEqual(
      bindingNamesTheScriptReads.sort(),
    );
  });
});

describe("a built site's files as Cloudflare takes them", () => {
  it("hashes the files at hand, adds the public files unread, and keeps the redirects apart", async () => {
    const logo = { sitePath: "/images/logo.png", contentHash: "c".repeat(64), size: 4, readFileContent: vi.fn(async () => new Uint8Array(4)) };

    const { publishedSiteAssets, redirectsFileContent } = await preparePublishedSiteFiles(
      new Map([
        ["index.html", "<h1>Home</h1>"],
        ["_redirects", "/old /about 308\n"],
      ]),
      [logo],
      "codejika.com",
    );

    expect(redirectsFileContent).toBe("/old /about 308\n");
    expect(publishedSiteAssets.map((publishedSiteAsset) => publishedSiteAsset.sitePath).sort()).toEqual(["/images/logo.png", "/index.html", "/sitemap.xml"]);
    expect(publishedSiteAssets.find((publishedSiteAsset) => publishedSiteAsset.sitePath === "/index.html")).toMatchObject({
      contentHash: await hashSiteFileContent(new TextEncoder().encode("<h1>Home</h1>")),
      size: 13,
    });
    expect(publishedSiteAssets).toContain(logo);
    expect(logo.readFileContent).not.toHaveBeenCalled();
    const sitemap = publishedSiteAssets.find((publishedSiteAsset) => publishedSiteAsset.sitePath === "/sitemap.xml")!;
    expect(new TextDecoder().decode(await sitemap.readFileContent())).toContain("<loc>https://codejika.com/</loc>");
  });
});

describe("a published site's sitemap", () => {
  it("lists each page at its address and leaves out the 404 page and the article template", () => {
    const sitemap = createPublishedSiteSitemap("https://codejika.com", [
      "index.html",
      "about.html",
      "news/hello world.html",
      "404.html",
      "news_article_template.html",
      "images/logo.png",
    ]);
    expect(sitemap).toContain("<loc>https://codejika.com/</loc>");
    expect(sitemap).toContain("<loc>https://codejika.com/about</loc>");
    expect(sitemap).toContain("<loc>https://codejika.com/news/hello%20world</loc>");
    expect(sitemap).not.toMatch(/404|news_article_template|logo/);
  });
});
