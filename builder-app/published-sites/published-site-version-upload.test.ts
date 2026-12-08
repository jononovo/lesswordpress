/**
 * Publishing from the builder app: a version is built in the browser and
 * uploaded through the builder Worker's relay routes. Here a stand-in for
 * the builder API answers as the Worker would, with Cloudflare behind it.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { hashSiteFileContent, publishedSiteAssetHash } from "../../site-publisher/site-file-content-hashes";
import { builderApiErrorMessage } from "../builder-api/builder-api-error-message";
import { putSiteOnline, shareSiteDraftPreview } from "./published-site-version-upload";

const textEncoder = new TextEncoder();
const PHOTO_BYTES = new Uint8Array([255, 216, 255, 224, 1]);

/** The site's files as the builder keeps them; Cloudflare already has every one but the home page and the new photo. */
const SITE_FILES: Record<string, Uint8Array<ArrayBuffer>> = {
  "config.json": textEncoder.encode(JSON.stringify({ id: "acme", displayName: "Acme" })),
  "pages/index.html": textEncoder.encode('<h1>Home</h1><div data-module="contact-form"></div>'),
  "images/logo.png": new Uint8Array([137, 80, 78, 71, 1]),
  "images/new-photo.jpg": PHOTO_BYTES,
  "downloads/kit.pdf": textEncoder.encode("%PDF-1.7"),
};

const SITE_RECORD = {
  id: "acme",
  displayName: "Acme",
  liveVersion: "live-version",
  draftVersion: "draft-version",
  liveVersionChangeCount: 3,
  onlineLiveVersionChangeCount: 2,
  domains: ["acme.org"],
};

interface BuilderApiCall {
  method: string;
  path: string;
  headers: Headers;
  jsonBody?: any;
  formBody?: FormData;
}

afterEach(() => vi.unstubAllGlobals());

/**
 * Answers the builder API calls a publish makes: the site's record, the
 * install's settings, the version's file list and contents, and the relay
 * routes, where Cloudflare asks for the home page and the new photo.
 */
async function fakeBuilderApi(versionsAnswer: () => Response) {
  const listedFiles = await Promise.all(
    Object.entries(SITE_FILES).map(async ([path, fileContent]) => ({
      path,
      size: fileContent.byteLength,
      contentHash: await hashSiteFileContent(fileContent),
      ext: path.slice(path.lastIndexOf(".") + 1),
    })),
  );
  const builderApiCalls: BuilderApiCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input), "http://builder.test");
      const builderApiCall: BuilderApiCall = { method: init.method ?? "GET", path: `${url.pathname}${url.search}`, headers: new Headers(init.headers) };
      if (typeof init.body === "string") builderApiCall.jsonBody = JSON.parse(init.body);
      if (init.body instanceof FormData) builderApiCall.formBody = init.body;
      builderApiCalls.push(builderApiCall);

      if (url.pathname === "/api/builder/sites/acme") return Response.json(SITE_RECORD);
      if (url.pathname === "/api/builder/published-site-settings") return Response.json({ turnstileSiteKey: "turnstile-site-key", workersDevSubdomain: "owner" });
      if (url.pathname === "/api/builder/sites/acme/files") return Response.json({ items: listedFiles });
      if (url.pathname.startsWith("/api/builder/site-file-contents/")) {
        const listedFile = listedFiles.find((siteFile) => url.pathname.endsWith(`/${siteFile.contentHash}`));
        return listedFile ? new Response(SITE_FILES[listedFile.path]) : Response.json({ error: "Not found" }, { status: 404 });
      }
      if (url.pathname.endsWith("/published-site/assets-upload-session")) {
        const { manifest } = builderApiCall.jsonBody;
        return Response.json({ uploadToken: "upload-token", buckets: [[manifest["/index.html"].hash, manifest["/images/new-photo.jpg"].hash]] });
      }
      if (url.pathname.endsWith("/published-site/assets-upload")) return Response.json({ completionToken: "completion-token" });
      if (url.pathname.endsWith("/published-site/versions")) return versionsAnswer();
      return Response.json({ error: "Not found" }, { status: 404 });
    }),
  );
  return { builderApiCalls, listedFiles };
}

const callTo = (builderApiCalls: BuilderApiCall[], pathEnding: string) => builderApiCalls.find((builderApiCall) => builderApiCall.path.endsWith(pathEnding));

const publishedVersionAnswer = (previewLink: string | null) => () =>
  Response.json({ publishedSiteWorkerName: "lesswordpress-site-acme", versionId: "0123abcd-0000", previewLink, isLive: false, siteHostnames: ["acme.org"] });

describe("putting a site online from the browser", () => {
  it("builds the live version, sends only the files Cloudflare asks for, and makes it live at the change count it was built from", async () => {
    const { builderApiCalls, listedFiles } = await fakeBuilderApi(publishedVersionAnswer("https://0123abcd-lesswordpress-site-acme.owner.workers.dev"));

    await putSiteOnline("acme");

    const callPaths = builderApiCalls.map((builderApiCall) => builderApiCall.path);
    expect(callPaths.indexOf("/api/builder/sites/acme")).toBeLessThan(callPaths.indexOf("/api/builder/sites/acme/files?version=live-version"));

    const { manifest } = callTo(builderApiCalls, "/assets-upload-session")!.jsonBody;
    expect(Object.keys(manifest)).toEqual(expect.arrayContaining(["/index.html", "/404.html", "/sitemap.xml", "/shared-assets/site-forms.js"]));
    expect(Object.keys(manifest).filter((sitePath) => /^\/(images|downloads|pages)\/|config/.test(sitePath)).sort()).toEqual([
      "/downloads/kit.pdf",
      "/images/logo.png",
      "/images/new-photo.jpg",
    ]);
    for (const publicFile of listedFiles.filter((siteFile) => /^(images|downloads)\//.test(siteFile.path))) {
      expect(manifest[`/${publicFile.path}`]).toEqual({ hash: await publishedSiteAssetHash(publicFile.contentHash, `/${publicFile.path}`), size: publicFile.size });
    }

    const readContentHashes = callPaths.filter((path) => path.startsWith("/api/builder/site-file-contents/")).map((path) => path.split("/").pop());
    const contentHashOf = (filePath: string) => listedFiles.find((siteFile) => siteFile.path === filePath)!.contentHash;
    expect(readContentHashes).toContain(contentHashOf("images/new-photo.jpg"));
    expect(readContentHashes).not.toContain(contentHashOf("images/logo.png"));
    expect(readContentHashes).not.toContain(contentHashOf("downloads/kit.pdf"));

    const bucketCall = callTo(builderApiCalls, "/assets-upload")!;
    expect(bucketCall.headers.get("x-assets-upload-token")).toBe("upload-token");
    const uploadedHomePage = atob(await (bucketCall.formBody!.get(manifest["/index.html"].hash) as File).text());
    expect(uploadedHomePage).toContain('data-turnstile-site-key="turnstile-site-key"');
    const uploadedPhoto = bucketCall.formBody!.get(manifest["/images/new-photo.jpg"].hash) as File;
    expect(await uploadedPhoto.text()).toBe(btoa(String.fromCharCode(...PHOTO_BYTES)));
    expect(uploadedPhoto.type).toBe("image/jpeg");

    expect(callTo(builderApiCalls, "/published-site/versions")!.jsonBody).toEqual({
      siteVersion: "live-version",
      assetsCompletionToken: "completion-token",
      makeLive: true,
      liveVersionChangeCount: 3,
    });
  });

  it("throws the API's refusal for the screen to show", async () => {
    const missingSettings = "Publishing needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.";
    await fakeBuilderApi(() => Response.json({ error: missingSettings }, { status: 503 }));
    expect(builderApiErrorMessage(await putSiteOnline("acme").catch((putOnlineFailure: unknown) => putOnlineFailure))).toBe(missingSettings);
  });
});

describe("sharing a preview of the draft", () => {
  it("uploads the draft without making it live and answers its preview link", async () => {
    const { builderApiCalls } = await fakeBuilderApi(publishedVersionAnswer("https://0123abcd-lesswordpress-site-acme.owner.workers.dev"));

    expect(await shareSiteDraftPreview("acme")).toBe("https://0123abcd-lesswordpress-site-acme.owner.workers.dev");

    expect(callTo(builderApiCalls, "/files?version=draft-version")).toBeDefined();
    expect(callTo(builderApiCalls, "/published-site/versions")!.jsonBody).toEqual({
      siteVersion: "draft-version",
      assetsCompletionToken: "completion-token",
      makeLive: false,
    });
  });

  it("shows the API's answer before the site's first upload, and says when Cloudflare gave no link", async () => {
    const firstUploadRefusal = "Publish the site once before sharing a preview: a site's first upload goes live.";
    await fakeBuilderApi(() => Response.json({ error: firstUploadRefusal }, { status: 409 }));
    expect(builderApiErrorMessage(await shareSiteDraftPreview("acme").catch((shareFailure: unknown) => shareFailure))).toBe(firstUploadRefusal);

    vi.unstubAllGlobals();
    await fakeBuilderApi(publishedVersionAnswer(null));
    await expect(shareSiteDraftPreview("acme")).rejects.toThrow("Cloudflare gave no preview link: the account has no workers.dev subdomain yet.");
  });
});
