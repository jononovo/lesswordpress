import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeCloudflareApi, testCredentials } from "./fake-cloudflare-api-for-tests";
import {
  cloudflarePublishedSiteAssetsUploadCalls,
  publishedSiteAssetInMemory,
  uploadPublishedSiteAssets,
  type PublishedSiteAsset,
} from "./published-site-assets-upload";
import { attachPublishedSiteDomain } from "./published-site-domain-attachment";
import {
  deployPublishedSiteWorkerVersion,
  enablePublishedSitePreviewLinks,
  publishedSiteVersionPreviewLink,
  uploadPublishedSiteWorkerVersion,
} from "./published-site-worker-versions";
import { hashSiteFileContent, publishedSiteAssetHash } from "./site-file-content-hashes";

const textEncoder = new TextEncoder();

afterEach(() => {
  vi.restoreAllMocks();
});

/** Uploads straight to Cloudflare, as the CLI does, for files whose bytes are at hand. */
async function uploadFilesAtHand(siteFiles: Record<string, Uint8Array>) {
  const publishedSiteAssets = await Promise.all(Object.entries(siteFiles).map(([sitePath, fileContent]) => publishedSiteAssetInMemory(sitePath, fileContent)));
  return uploadPublishedSiteAssets(cloudflarePublishedSiteAssetsUploadCalls(testCredentials, "site-example"), publishedSiteAssets);
}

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

    const completionToken = await uploadFilesAtHand({
      "/index.html": textEncoder.encode("<h1>Home</h1>"),
      "/images/logo.png": new Uint8Array([137, 80, 78, 71]),
    });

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
    const completionToken = await uploadFilesAtHand({ "/index.html": textEncoder.encode("<h1>Home</h1>") });
    expect(completionToken).toBe("completion-token");
    expect(recordedCalls).toHaveLength(1);
  });

  it("reads only the files Cloudflare asks for, knowing the others by their content hash", async () => {
    const logoContent = new Uint8Array([137, 80, 78, 71]);
    const downloadContent = textEncoder.encode("%PDF-1.7");
    const fileKnownByHash = async (sitePath: string, fileContent: Uint8Array): Promise<PublishedSiteAsset> => ({
      sitePath,
      contentHash: await hashSiteFileContent(fileContent),
      size: fileContent.byteLength,
      readFileContent: vi.fn(async () => fileContent),
    });
    const logo = await fileKnownByHash("/images/logo.png", logoContent);
    const download = await fileKnownByHash("/downloads/kit.pdf", downloadContent);
    let manifest: Record<string, { hash: string; size: number }> = {};
    const recordedCalls = fakeCloudflareApi((apiCall) => {
      if (apiCall.url.pathname.endsWith("/assets-upload-session")) {
        manifest = apiCall.jsonBody.manifest;
        return { result: { jwt: "upload-token", buckets: [[manifest["/downloads/kit.pdf"]!.hash]] } };
      }
      return { httpStatus: 201, result: { jwt: "completion-token" } };
    });

    const completionToken = await uploadPublishedSiteAssets(cloudflarePublishedSiteAssetsUploadCalls(testCredentials, "site-example"), [logo, download]);

    expect(completionToken).toBe("completion-token");
    expect(manifest).toEqual({
      "/images/logo.png": { hash: await publishedSiteAssetHash(logo.contentHash, "/images/logo.png"), size: 4 },
      "/downloads/kit.pdf": { hash: await publishedSiteAssetHash(download.contentHash, "/downloads/kit.pdf"), size: 8 },
    });
    expect(logo.readFileContent).not.toHaveBeenCalled();
    expect(download.readFileContent).toHaveBeenCalledTimes(1);
    const uploadedFile = recordedCalls[1]?.formBody?.get(manifest["/downloads/kit.pdf"]!.hash) as File;
    expect(await uploadedFile.text()).toBe(btoa("%PDF-1.7"));
    expect(uploadedFile.type).toBe("application/pdf");
  });

  it("gives identical files of the same kind the same hash", async () => {
    const recordedCalls = fakeCloudflareApi(() => ({ result: { jwt: "completion-token", buckets: [] } }));
    await uploadFilesAtHand({
      "/a.css": textEncoder.encode("body{}"),
      "/b.css": textEncoder.encode("body{}"),
      "/c.txt": textEncoder.encode("body{}"),
    });
    const { manifest } = recordedCalls[0]?.jsonBody;
    expect(manifest["/a.css"].hash).toBe(manifest["/b.css"].hash);
    expect(manifest["/c.txt"].hash).not.toBe(manifest["/a.css"].hash);
  });
});

describe("uploading a site's Worker version", () => {
  const versionUpload = {
    publishedSiteWorkerName: "site-example",
    publishedSiteWorkerModuleCode: "export default {}",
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
