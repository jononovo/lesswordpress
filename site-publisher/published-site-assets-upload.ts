import {
  cloudflareAccountApiPath,
  requestCloudflareApi,
  type CloudflareAccountCredentials,
  type RelayedRequestBody,
} from "./cloudflare-api-request";
import { publishedSiteFileContentType } from "./published-site-file-content-types";
import { encodeSiteFileContentAsBase64 } from "./site-file-content-base64";
import { hashSiteFileContent, publishedSiteAssetHash } from "./site-file-content-hashes";

/**
 * A file a published site serves, known by the SHA-256 hash and size of
 * its content: Cloudflare's upload hash is worked out from them, so its
 * bytes are read only when Cloudflare asks for the file.
 */
export interface PublishedSiteAsset {
  /** Address on the site, starting with "/", e.g. "/images/logo.png". */
  sitePath: string;
  /** SHA-256 of the content, in hex (`hashSiteFileContent`). */
  contentHash: string;
  /** Bytes. */
  size: number;
  readFileContent: () => Promise<Uint8Array>;
}

/** Each file's Direct Upload hash and size, by its address on the site. */
export type PublishedSiteAssetsManifest = Record<string, { hash: string; size: number }>;

export interface PublishedSiteAssetsUploadSession {
  /** Authorizes the uploads. When Cloudflare needs no files, it is the completion token itself. */
  uploadToken: string;
  /** The hashes of the files Cloudflare doesn't have yet, in the groups to upload them in. */
  buckets: string[][];
}

/**
 * The two calls of Cloudflare's Direct Upload flow: straight to Cloudflare
 * from the CLI (`cloudflarePublishedSiteAssetsUploadCalls`), or through the
 * builder Worker's relay routes from the builder app, which has no API token.
 */
export interface PublishedSiteAssetsUploadCalls {
  openUploadSession: (manifest: PublishedSiteAssetsManifest) => Promise<PublishedSiteAssetsUploadSession>;
  /** Uploads one bucket, a multipart form with each file base64-encoded under its hash. The last bucket answers the completion token. */
  uploadBucket: (uploadToken: string, bucketUploadForm: FormData) => Promise<string | undefined>;
}

/** A file whose bytes are at hand, such as a page the renderer drew or a file the CLI read: hashed in memory. */
export async function publishedSiteAssetInMemory(sitePath: string, fileContent: Uint8Array): Promise<PublishedSiteAsset> {
  return { sitePath, contentHash: await hashSiteFileContent(fileContent), size: fileContent.byteLength, readFileContent: async () => fileContent };
}

/**
 * Uploads a site's files through Cloudflare's Direct Upload flow and returns
 * the completion token a Worker version needs. The manifest comes from each
 * file's content hash and size; Cloudflare asks only for the files it hasn't
 * stored yet, and only those are read.
 */
export async function uploadPublishedSiteAssets(
  uploadCalls: PublishedSiteAssetsUploadCalls,
  publishedSiteAssets: PublishedSiteAsset[],
): Promise<string> {
  const assetHashes = await Promise.all(
    publishedSiteAssets.map((publishedSiteAsset) => publishedSiteAssetHash(publishedSiteAsset.contentHash, publishedSiteAsset.sitePath)),
  );
  const publishedSiteAssetsByAssetHash = new Map(assetHashes.map((assetHash, assetIndex) => [assetHash, publishedSiteAssets[assetIndex]!]));

  const uploadSession = await uploadCalls.openUploadSession(
    Object.fromEntries(
      publishedSiteAssets.map((publishedSiteAsset, assetIndex) => [
        publishedSiteAsset.sitePath,
        { hash: assetHashes[assetIndex]!, size: publishedSiteAsset.size },
      ]),
    ),
  );
  if (uploadSession.buckets.length === 0) return uploadSession.uploadToken;

  let completionToken = "";
  for (const bucketAssetHashes of uploadSession.buckets) {
    const bucketAssets = bucketAssetHashes.map((assetHash) => {
      const publishedSiteAsset = publishedSiteAssetsByAssetHash.get(assetHash);
      if (!publishedSiteAsset) throw new Error(`Cloudflare asked for a file that isn't in this site (${assetHash})`);
      return { assetHash, publishedSiteAsset };
    });
    const bucketFileContents = await Promise.all(bucketAssets.map(({ publishedSiteAsset }) => publishedSiteAsset.readFileContent()));
    const bucketUploadForm = new FormData();
    bucketAssets.forEach(({ assetHash, publishedSiteAsset }, bucketIndex) => {
      bucketUploadForm.append(
        assetHash,
        new File([encodeSiteFileContentAsBase64(bucketFileContents[bucketIndex]!)], assetHash, {
          type: publishedSiteFileContentType(publishedSiteAsset.sitePath),
        }),
        assetHash,
      );
    });
    completionToken = (await uploadCalls.uploadBucket(uploadSession.uploadToken, bucketUploadForm)) ?? completionToken;
  }
  if (!completionToken) throw new Error("Cloudflare returned no completion token after uploading the site's files");
  return completionToken;
}

/** The upload calls straight to Cloudflare, as the CLI makes them with the account's API token. */
export function cloudflarePublishedSiteAssetsUploadCalls(
  credentials: CloudflareAccountCredentials,
  publishedSiteWorkerName: string,
): PublishedSiteAssetsUploadCalls {
  return {
    openUploadSession: (manifest) => openPublishedSiteAssetsUploadSession(credentials, publishedSiteWorkerName, manifest),
    uploadBucket: (uploadToken, bucketUploadForm) => uploadPublishedSiteAssetsBucket(credentials, uploadToken, { formBody: bucketUploadForm }),
  };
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
 * its hash, as `uploadPublishedSiteAssets` builds it. The CLI sends the form
 * itself; the builder Worker passes on the one the builder app sent,
 * unread. The last bucket answers the completion token.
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
