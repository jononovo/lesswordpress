import {
  cloudflareAccountApiPath,
  requestCloudflareApi,
  type CloudflareAccountCredentials,
  type RelayedRequestBody,
} from "./cloudflare-api-request";
import { publishedSiteFileContentType } from "./published-site-file-content-types";
import { hashSiteFileContent, publishedSiteAssetHash } from "./site-file-content-hashes";

export interface PublishedSiteAsset {
  /** Address on the site, starting with "/", e.g. "/images/logo.png". */
  sitePath: string;
  fileContent: Uint8Array;
}

/** Each file's Direct Upload hash and size, by its address on the site. */
export type PublishedSiteAssetsManifest = Record<string, { hash: string; size: number }>;

export interface PublishedSiteAssetsUploadSession {
  /** Authorizes the uploads. When Cloudflare needs no files, it is the completion token itself. */
  uploadToken: string;
  /** The hashes of the files Cloudflare doesn't have yet, in the groups to upload them in. */
  buckets: string[][];
}

interface PublishedSiteAssetManifestEntry {
  publishedSiteAsset: PublishedSiteAsset;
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
    publishedSiteAssets.map(async (publishedSiteAsset): Promise<PublishedSiteAssetManifestEntry> => ({
      publishedSiteAsset,
      assetHash: await publishedSiteAssetHash(await hashSiteFileContent(publishedSiteAsset.fileContent), publishedSiteAsset.sitePath),
    })),
  );
  const manifestEntriesByAssetHash = new Map(manifestEntries.map((manifestEntry) => [manifestEntry.assetHash, manifestEntry]));

  const uploadSession = await openPublishedSiteAssetsUploadSession(
    credentials,
    publishedSiteWorkerName,
    Object.fromEntries(
      manifestEntries.map((manifestEntry) => [
        manifestEntry.publishedSiteAsset.sitePath,
        { hash: manifestEntry.assetHash, size: manifestEntry.publishedSiteAsset.fileContent.byteLength },
      ]),
    ),
  );
  if (uploadSession.buckets.length === 0) return uploadSession.uploadToken;

  let completionToken = "";
  for (const bucketAssetHashes of uploadSession.buckets) {
    const bucketUploadForm = new FormData();
    for (const assetHash of bucketAssetHashes) {
      const manifestEntry = manifestEntriesByAssetHash.get(assetHash);
      if (!manifestEntry) throw new Error(`Cloudflare asked for a file that isn't in this site (${assetHash})`);
      bucketUploadForm.append(
        assetHash,
        new File([encodeBase64(manifestEntry.publishedSiteAsset.fileContent)], assetHash, {
          type: publishedSiteFileContentType(manifestEntry.publishedSiteAsset.sitePath),
        }),
        assetHash,
      );
    }
    completionToken =
      (await uploadPublishedSiteAssetsBucket(credentials, uploadSession.uploadToken, { formBody: bucketUploadForm })) ?? completionToken;
  }
  if (!completionToken) throw new Error("Cloudflare returned no completion token after uploading the site's files");
  return completionToken;
}

/** Starts an upload of a site's files: Cloudflare compares the manifest with the files it has and answers which it needs. */
export async function openPublishedSiteAssetsUploadSession(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
  manifest: PublishedSiteAssetsManifest,
): Promise<PublishedSiteAssetsUploadSession> {
  const uploadSession = await requestCloudflareApi<{ jwt: string; buckets: string[][] }>(
    credentials,
    cloudflareAccountApiPath(credentials, `/workers/scripts/${publishedSiteWorkerName}/assets-upload-session`),
    { method: "POST", jsonBody: { manifest } },
  );
  return { uploadToken: uploadSession.jwt, buckets: uploadSession.buckets };
}

/**
 * Uploads one bucket: a multipart form with each file base64-encoded under
 * its hash. The CLI builds the form itself; the builder Worker passes on
 * the one the builder app built, unread. The last bucket answers the
 * completion token.
 */
export async function uploadPublishedSiteAssetsBucket(
  credentials: CloudflareAccountCredentials,
  uploadToken: string,
  bucketUpload: { formBody: FormData } | { relayedBody: RelayedRequestBody },
): Promise<string | undefined> {
  const bucketUploadResult = await requestCloudflareApi<{ jwt?: string } | null>(
    credentials,
    cloudflareAccountApiPath(credentials, "/workers/assets/upload?base64=true"),
    { method: "POST", bearerToken: uploadToken, ...bucketUpload },
  );
  return bucketUploadResult?.jwt || undefined;
}

function encodeBase64(fileContent: Uint8Array): string {
  let binaryText = "";
  for (let chunkStart = 0; chunkStart < fileContent.length; chunkStart += 0x8000) {
    binaryText += String.fromCharCode(...fileContent.subarray(chunkStart, chunkStart + 0x8000));
  }
  return btoa(binaryText);
}
