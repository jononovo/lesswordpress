import { afterEach, describe, expect, it, vi } from "vitest";
import type { CloudflareAccountCredentials } from "./cloudflare-api-request";
import { uploadPublishedSiteAssets } from "./published-site-assets-upload";
import { attachPublishedSiteDomain } from "./published-site-domain-attachment";
import {
  deployPublishedSiteWorkerVersion,
  enablePublishedSitePreviewLinks,
  publishedSiteVersionPreviewLink,
  uploadPublishedSiteWorkerVersion,
} from "./published-site-worker-versions";

const testCredentials: CloudflareAccountCredentials = {
  cloudflareApiToken: "test-api-token",
  cloudflareAccountId: "test-account",
};

interface RecordedCloudflareApiCall {
  method: string;
  url: URL;
  authorization: string | null;
  jsonBody?: any;
  formBody?: FormData;
}

interface FakeCloudflareApiAnswer {
  httpStatus?: number;
  result?: unknown;
  errors?: { code: number; message: string }[];
}

function fakeCloudflareApi(answerCall: (apiCall: RecordedCloudflareApiCall) => FakeCloudflareApiAnswer) {
  const recordedCalls: RecordedCloudflareApiCall[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const apiRequest = new Request(input, init);
    const contentType = apiRequest.headers.get("content-type") ?? "";
    const apiCall: RecordedCloudflareApiCall = {
      method: apiRequest.method,
      url: new URL(apiRequest.url),
      authorization: apiRequest.headers.get("authorization"),
    };
    if (contentType.includes("application/json")) apiCall.jsonBody = await apiRequest.json();
    if (contentType.includes("multipart/form-data")) apiCall.formBody = await apiRequest.formData();
    recordedCalls.push(apiCall);
    const answer = answerCall(apiCall);
    const httpStatus = answer.httpStatus ?? 200;
    return Response.json(
      { success: httpStatus < 400, result: answer.result ?? null, errors: answer.errors ?? [] },
      { status: httpStatus },
    );
  });
  return recordedCalls;
}

const textEncoder = new TextEncoder();

afterEach(() => {
  vi.restoreAllMocks();
});

describe("uploading a site's files", () => {
  it("sends a manifest of every file, then only the files Cloudflare asks for", async () => {
    let requestedAssetHash = "";
    const recordedCalls = fakeCloudflareApi((apiCall) => {
      if (apiCall.url.pathname.endsWith("/assets-upload-session")) {
        requestedAssetHash = apiCall.jsonBody.manifest["/index.html"].hash;
        return { result: { jwt: "upload-token", buckets: [[requestedAssetHash]] } };
      }
      return { httpStatus: 201, result: { jwt: "completion-token" } };
    });

    const completionToken = await uploadPublishedSiteAssets(testCredentials, "site-example", [
      { sitePath: "/index.html", fileContent: textEncoder.encode("<h1>Home</h1>") },
      { sitePath: "/images/logo.png", fileContent: new Uint8Array([137, 80, 78, 71]) },
    ]);

    expect(completionToken).toBe("completion-token");
    const [sessionCall, uploadCall] = recordedCalls;
    expect(sessionCall?.url.pathname).toBe("/client/v4/accounts/test-account/workers/scripts/site-example/assets-upload-session");
    expect(sessionCall?.jsonBody.manifest).toEqual({
      "/index.html": { hash: expect.stringMatching(/^[0-9a-f]{32}$/), size: 13 },
      "/images/logo.png": { hash: expect.stringMatching(/^[0-9a-f]{32}$/), size: 4 },
    });
    expect(uploadCall?.url.search).toBe("?base64=true");
    expect(uploadCall?.authorization).toBe("Bearer upload-token");
    const uploadedFile = uploadCall?.formBody?.get(requestedAssetHash) as File;
    expect(await uploadedFile.text()).toBe(btoa("<h1>Home</h1>"));
    expect(uploadedFile.type).toBe("text/html; charset=utf-8");
    expect(recordedCalls).toHaveLength(2);
  });

  it("skips the upload when Cloudflare already has every file", async () => {
    const recordedCalls = fakeCloudflareApi(() => ({ result: { jwt: "completion-token", buckets: [] } }));
    const completionToken = await uploadPublishedSiteAssets(testCredentials, "site-example", [
      { sitePath: "/index.html", fileContent: textEncoder.encode("<h1>Home</h1>") },
    ]);
    expect(completionToken).toBe("completion-token");
    expect(recordedCalls).toHaveLength(1);
  });

  it("gives identical files of the same kind the same hash", async () => {
    const recordedCalls = fakeCloudflareApi(() => ({ result: { jwt: "completion-token", buckets: [] } }));
    await uploadPublishedSiteAssets(testCredentials, "site-example", [
      { sitePath: "/a.css", fileContent: textEncoder.encode("body{}") },
      { sitePath: "/b.css", fileContent: textEncoder.encode("body{}") },
      { sitePath: "/c.txt", fileContent: textEncoder.encode("body{}") },
    ]);
    const { manifest } = recordedCalls[0]?.jsonBody;
    expect(manifest["/a.css"].hash).toBe(manifest["/b.css"].hash);
    expect(manifest["/c.txt"].hash).not.toBe(manifest["/a.css"].hash);
  });
});

describe("uploading a site's Worker version", () => {
  const versionUpload = {
    publishedSiteWorkerName: "site-example",
    publishedSiteWorkerModuleCode: "export default {}",
    compatibilityDate: "2026-12-01",
    assetsCompletionToken: "completion-token",
    redirectsFileContent: "/old /new 308\n",
    bindings: [{ type: "plain_text" as const, name: "SITE_ID", text: "example" }],
    versionMessage: "Draft from the CLI",
  };

  it("uploads a version without making it live", async () => {
    const recordedCalls = fakeCloudflareApi(() => ({ result: { id: "0123abcd-0000-4000-8000-000000000000" } }));

    const uploadedVersion = await uploadPublishedSiteWorkerVersion(testCredentials, versionUpload);

    expect(uploadedVersion).toEqual({ versionId: "0123abcd-0000-4000-8000-000000000000", isLive: false });
    const [versionCall] = recordedCalls;
    expect(versionCall?.method).toBe("POST");
    expect(versionCall?.url.pathname).toBe("/client/v4/accounts/test-account/workers/scripts/site-example/versions");
    const uploadMetadata = JSON.parse(await (versionCall?.formBody?.get("metadata") as File).text());
    expect(uploadMetadata).toEqual({
      main_module: "published-site-worker.js",
      compatibility_date: "2026-12-01",
      bindings: [{ type: "plain_text", name: "SITE_ID", text: "example" }],
      assets: {
        jwt: "completion-token",
        config: {
          not_found_handling: "404-page",
          html_handling: "auto-trailing-slash",
          run_worker_first: ["/api/*"],
          _redirects: "/old /new 308\n",
        },
      },
      annotations: { "workers/message": "Draft from the CLI" },
    });
    const uploadedModule = versionCall?.formBody?.get("published-site-worker.js") as File;
    expect(uploadedModule.type).toBe("application/javascript+module");
    expect(await uploadedModule.text()).toBe("export default {}");
  });

  it("creates the Worker on a site's first publish, which makes it live", async () => {
    const recordedCalls = fakeCloudflareApi((apiCall) => {
      if (apiCall.url.pathname.endsWith("/versions")) {
        return { httpStatus: 404, errors: [{ code: 10007, message: "workers.api.error.script_not_found" }] };
      }
      if (apiCall.method === "GET") {
        return { result: { deployments: [{ versions: [{ version_id: "live-version", percentage: 100 }] }] } };
      }
      return { result: { id: "site-example" } };
    });

    const uploadedVersion = await uploadPublishedSiteWorkerVersion(testCredentials, versionUpload);

    expect(uploadedVersion).toEqual({ versionId: "live-version", isLive: true });
    expect(recordedCalls.map((apiCall) => `${apiCall.method} ${apiCall.url.pathname.split("/site-example")[1] ?? ""}`)).toEqual([
      "POST /versions",
      "PUT ",
      "GET /deployments",
    ]);
  });

  it("makes a version live", async () => {
    const recordedCalls = fakeCloudflareApi(() => ({ result: {} }));
    await deployPublishedSiteWorkerVersion(testCredentials, "site-example", "draft-version", "Published from the CLI");
    expect(recordedCalls[0]?.url.pathname).toBe("/client/v4/accounts/test-account/workers/scripts/site-example/deployments");
    expect(recordedCalls[0]?.jsonBody).toEqual({
      strategy: "percentage",
      versions: [{ version_id: "draft-version", percentage: 100 }],
      annotations: { "workers/message": "Published from the CLI" },
    });
  });

  it("turns on preview links and builds a version's link", async () => {
    const recordedCalls = fakeCloudflareApi((apiCall) =>
      apiCall.method === "GET"
        ? { result: { subdomain: { enabled: true, previews_enabled: true, preview_url_suffix: "-site-example.owner.workers.dev" } } }
        : { result: { enabled: true, previews_enabled: true } },
    );

    const previewLinkSuffix = await enablePublishedSitePreviewLinks(testCredentials, "site-example");

    expect(recordedCalls[0]?.jsonBody).toEqual({ enabled: true, previews_enabled: true });
    expect(previewLinkSuffix).toBe("-site-example.owner.workers.dev");
    expect(publishedSiteVersionPreviewLink("0123abcd-0000-4000-8000-000000000000", previewLinkSuffix!)).toBe(
      "https://0123abcd-site-example.owner.workers.dev",
    );
  });
});

describe("attaching a site's domain", () => {
  it("finds the hostname's zone and attaches the domain to the site's Worker", async () => {
    const recordedCalls = fakeCloudflareApi((apiCall) => {
      if (apiCall.url.pathname === "/client/v4/zones") {
        return { result: apiCall.url.searchParams.get("name") === "example.co.za" ? [{ id: "zone-123" }] : [] };
      }
      return { result: { hostname: "www.example.co.za" } };
    });

    await attachPublishedSiteDomain(testCredentials, "site-example", "www.example.co.za");

    expect(recordedCalls.map((apiCall) => apiCall.url.searchParams.get("name"))).toEqual(["www.example.co.za", "example.co.za", null]);
    expect(recordedCalls[2]?.jsonBody).toEqual({
      hostname: "www.example.co.za",
      service: "site-example",
      zone_id: "zone-123",
      enabled: true,
    });
  });
});
