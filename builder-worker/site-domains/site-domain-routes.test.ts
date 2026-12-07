import { desc } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { auditLogTable } from "../../database/audit-log-table";
import { fakeCloudflareApi, testCredentials, type RecordedCloudflareApiCall } from "../../site-publisher/fake-cloudflare-api-for-tests";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";

let builderPlatform: BuilderPlatformForTests;

const ADMIN = "admin@example.org";
const EDITOR = "editor@example.org";
const CLOUDFLARE_SETTINGS = {
  CLOUDFLARE_ACCOUNT_ID: testCredentials.cloudflareAccountId,
  CLOUDFLARE_API_TOKEN: testCredentials.cloudflareApiToken,
};

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  await builderPlatform.addMember(ADMIN, "admin");
  await builderPlatform.addMember(EDITOR, "editor");
  for (const siteId of ["unpublished-site", "published-site", "other-site", "refused-site"]) {
    await builderPlatform.requestAs(ADMIN, "/api/builder/sites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: siteId, displayName: siteId }),
    });
  }
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => builderPlatform.dispose());

function connectDomain(siteId: string, hostname: string, memberEmail = ADMIN) {
  return builderPlatform.requestAs(
    memberEmail,
    `/api/builder/sites/${siteId}/domains`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ hostname }) },
    CLOUDFLARE_SETTINGS,
  );
}

async function siteDomains(siteId: string) {
  const site = await (await builderPlatform.requestAs(ADMIN, `/api/builder/sites/${siteId}`)).json<{ domains: string[] }>();
  return site.domains;
}

/** A Cloudflare account where `existingWorkerNames` have been published, with example.org as a zone. */
function answerForAccount(existingWorkerNames: string[]) {
  return (apiCall: RecordedCloudflareApiCall) => {
    const { pathname } = apiCall.url;
    if (pathname.includes("/workers/workers/")) {
      return existingWorkerNames.some((workerName) => pathname.endsWith(`/${workerName}`))
        ? { result: { id: "worker" } }
        : { httpStatus: 404, errors: [{ code: 10007, message: "workers.api.error.script_not_found" }] };
    }
    if (pathname === "/client/v4/zones") return { result: apiCall.url.searchParams.get("name") === "example.org" ? [{ id: "zone-1" }] : [] };
    if (pathname.endsWith("/workers/domains") && apiCall.method === "GET") return { result: [{ id: "attached-domain" }] };
    return { result: null };
  };
}

describe("a site's domains", () => {
  it("keeps a domain for an unpublished site's first publish", async () => {
    const recordedCalls = fakeCloudflareApi(answerForAccount([]));

    const response = await connectDomain("unpublished-site", "WWW.Example.org");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, domain: { hostname: "www.example.org", siteId: "unpublished-site" } });
    expect(recordedCalls.filter((apiCall) => apiCall.method === "PUT")).toEqual([]);
    expect(await siteDomains("unpublished-site")).toEqual(["www.example.org"]);
    expect((await connectDomain("unpublished-site", "www.not-on-this-account.net")).status).toBe(400);
    expect(await siteDomains("unpublished-site")).toEqual(["www.example.org"]);
  });

  it("attaches a domain to a published site's Worker straight away", async () => {
    const recordedCalls = fakeCloudflareApi(answerForAccount(["lesswordpress-site-published-site"]));

    const response = await connectDomain("published-site", "shop.example.org");

    expect(response.status).toBe(200);
    expect(recordedCalls.find((apiCall) => apiCall.method === "PUT")?.jsonBody).toEqual({
      hostname: "shop.example.org",
      service: "lesswordpress-site-published-site",
      zone_id: "zone-1",
      enabled: true,
    });
    const [auditEntry] = await builderPlatform.database.select().from(auditLogTable).orderBy(desc(auditLogTable.id)).limit(1);
    expect(auditEntry).toMatchObject({ action: "site.update", siteId: "published-site", target: "domains", metadata: { connected: "shop.example.org" } });
  });

  it("saves nothing when Cloudflare refuses, and says so for a domain not on the account", async () => {
    fakeCloudflareApi(answerForAccount(["lesswordpress-site-refused-site"]));
    const response = await connectDomain("refused-site", "www.not-on-this-account.net");
    expect(response.status).toBe(400);
    expect((await response.json<{ error: string }>()).error).toMatch(/isn't on a zone in this Cloudflare account/);

    vi.restoreAllMocks();
    fakeCloudflareApi((apiCall) =>
      apiCall.method === "PUT" ? { httpStatus: 409, errors: [{ code: 100117, message: "hostname already has externally managed DNS records" }] } : answerForAccount(["lesswordpress-site-refused-site"])(apiCall),
    );
    const refusedResponse = await connectDomain("refused-site", "blog.example.org");
    expect(refusedResponse.status).toBe(502);
    expect(await siteDomains("refused-site")).toEqual([]);
  });

  it("refuses a domain already connected, used by another site, or past ten", async () => {
    fakeCloudflareApi(answerForAccount([]));
    await connectDomain("other-site", "other.example.org");
    expect((await connectDomain("other-site", "other.example.org")).status).toBe(400);
    expect((await connectDomain("unpublished-site", "other.example.org")).status).toBe(400);
    expect((await connectDomain("other-site", "not a hostname")).status).toBe(400);
    for (let domainNumber = 2; domainNumber <= 10; domainNumber += 1) await connectDomain("other-site", `d${domainNumber}.example.org`);
    expect(await siteDomains("other-site")).toHaveLength(10);
    expect((await connectDomain("other-site", "d11.example.org")).status).toBe(400);
  });

  it("detaches a domain from the site's Worker and forgets it", async () => {
    const recordedCalls = fakeCloudflareApi(answerForAccount(["lesswordpress-site-published-site"]));
    await connectDomain("published-site", "gone.example.org");

    const response = await builderPlatform.requestAs(
      ADMIN,
      "/api/builder/sites/published-site/domains/gone.example.org",
      { method: "DELETE" },
      CLOUDFLARE_SETTINGS,
    );

    expect(response.status).toBe(204);
    expect(recordedCalls.filter((apiCall) => apiCall.method === "DELETE").map((apiCall) => apiCall.url.pathname)).toEqual([
      "/client/v4/accounts/test-account/workers/domains/attached-domain",
    ]);
    expect(await siteDomains("published-site")).not.toContain("gone.example.org");
    const missingResponse = await builderPlatform.requestAs(ADMIN, "/api/builder/sites/published-site/domains/gone.example.org", { method: "DELETE" });
    expect(missingResponse.status).toBe(404);
  });

  it("needs site.manage", async () => {
    fakeCloudflareApi(answerForAccount([]));
    expect((await connectDomain("unpublished-site", "editor.example.org", EDITOR)).status).toBe(403);
  });
});
