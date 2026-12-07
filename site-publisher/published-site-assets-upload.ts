import { cloudflareAccountApiPath, requestCloudflareApi, type CloudflareAccountCredentials } from "./cloudflare-api-request";
import { publishedSiteFileContentType, publishedSiteFileExtension } from "./published-site-file-content-types";

export interface PublishedSiteAsset {
  /** Address on the site, starting with "/", e.g. "/images/logo.png". */
  sitePath: string;
  fileContent: Uint8Array;
}

interface PublishedSiteAssetManifestEntry {
  publishedSiteAsset: PublishedSiteAsset;
  base64FileContent: string;
  assetHash: string;
}

/**
 * Uploads a site's files through Cloudflare's Direct Upload flow and returns
 * the completion token a Worker version needs. Cloudflare asks only for files
 * it hasn't stored yet.
 */
export async function uploadPublishedSiteAssets(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
  publishedSiteAssets: PublishedSiteAsset[],
): Promise<string> {
  const manifestEntries = await Promise.all(
    publishedSiteAssets.map(async (publishedSiteAsset): Promise<PublishedSiteAssetManifestEntry> => {
      const base64FileContent = encodeBase64(publishedSiteAsset.fileContent);
      return {
        publishedSiteAsset,
        base64FileContent,
        assetHash: await hashBase64PublishedSiteAsset(base64FileContent, publishedSiteAsset.sitePath),
      };
    }),
  );
  const manifestEntriesByAssetHash = new Map(manifestEntries.map((manifestEntry) => [manifestEntry.assetHash, manifestEntry]));

  const uploadSession = await requestCloudflareApi<{ jwt: string; buckets: string[][] }>(
    credentials,
    cloudflareAccountApiPath(credentials, `/workers/scripts/${publishedSiteWorkerName}/assets-upload-session`),
    {
      method: "POST",
      jsonBody: {
        manifest: Object.fromEntries(
          manifestEntries.map((manifestEntry) => [
            manifestEntry.publishedSiteAsset.sitePath,
            { hash: manifestEntry.assetHash, size: manifestEntry.publishedSiteAsset.fileContent.byteLength },
          ]),
        ),
      },
    },
  );
  if (uploadSession.buckets.length === 0) return uploadSession.jwt;

  let completionToken = "";
  for (const bucketAssetHashes of uploadSession.buckets) {
    const bucketUploadForm = new FormData();
    for (const assetHash of bucketAssetHashes) {
      const manifestEntry = manifestEntriesByAssetHash.get(assetHash);
      if (!manifestEntry) throw new Error(`Cloudflare asked for a file that isn't in this site (${assetHash})`);
      bucketUploadForm.append(
        assetHash,
        new File([manifestEntry.base64FileContent], assetHash, {
          type: publishedSiteFileContentType(manifestEntry.publishedSiteAsset.sitePath),
        }),
        assetHash,
      );
    }
    const bucketUploadResult = await requestCloudflareApi<{ jwt?: string } | null>(
      credentials,
      cloudflareAccountApiPath(credentials, "/workers/assets/upload?base64=true"),
      { method: "POST", formBody: bucketUploadForm, bearerToken: uploadSession.jwt },
    );
    if (bucketUploadResult?.jwt) completionToken = bucketUploadResult.jwt;
  }
  if (!completionToken) throw new Error("Cloudflare returned no completion token after uploading the site's files");
  return completionToken;
}

/**
 * A file's Direct Upload hash, the same for identical files of the same
 * kind. The builder also stores site file contents under it, so Publish can
 * send Cloudflare a site's manifest straight from the builder's records.
 */
export function hashPublishedSiteAsset(fileContent: Uint8Array, sitePath: string): Promise<string> {
  return hashBase64PublishedSiteAsset(encodeBase64(fileContent), sitePath);
}

/** First 32 hex characters of SHA-256 over the base64 content plus the extension, as Cloudflare's docs show. */
async function hashBase64PublishedSiteAsset(base64FileContent: string, sitePath: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(base64FileContent + publishedSiteFileExtension(sitePath)),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

function encodeBase64(fileContent: Uint8Array): string {
  let binaryText = "";
  for (let chunkStart = 0; chunkStart < fileContent.length; chunkStart += 0x8000) {
    binaryText += String.fromCharCode(...fileContent.subarray(chunkStart, chunkStart + 0x8000));
  }
  return btoa(binaryText);
}
