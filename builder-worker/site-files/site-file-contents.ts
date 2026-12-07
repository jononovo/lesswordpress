import { z } from "zod";

/**
 * Site file contents in R2, one object per distinct content at
 * `site-files/<content hash>`, shared by every version and every site that
 * has that file. The hash is the one Cloudflare's Direct Upload uses
 * (`hashPublishedSiteAsset` in site-publisher), computed by whoever sends
 * the file, so the Worker never hashes a large body itself.
 */
const SITE_FILE_CONTENT_HASH_RULE = /^[0-9a-f]{32}$/;

export const siteFileContentHashSchema = z.string().regex(SITE_FILE_CONTENT_HASH_RULE, "Must be 32 lowercase hex characters");

/** A file sent as its raw bytes carries its content hash in this header. */
export const contentHashHeaderSchema = z.object({ "x-content-hash": siteFileContentHashSchema });

const SITE_FILE_CONTENTS_FOLDER = "site-files";

function siteFileContentKey(contentHash: string): string {
  return `${SITE_FILE_CONTENTS_FOLDER}/${contentHash}`;
}

/** Stores a file's content under its hash. Contents are written once: one already stored isn't written again. */
export async function storeSiteFileContent(
  siteFiles: R2Bucket,
  contentHash: string,
  fileContent: ReadableStream | Uint8Array | string,
): Promise<void> {
  const contentKey = siteFileContentKey(contentHash);
  if (await siteFiles.head(contentKey)) return;
  await siteFiles.put(contentKey, fileContent);
}

/** The content stored under the hash, or null when there is none. */
export function readSiteFileContent(siteFiles: R2Bucket, contentHash: string): Promise<R2ObjectBody | null> {
  return siteFiles.get(siteFileContentKey(contentHash));
}
