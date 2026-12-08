import { z } from "zod";

/**
 * Site file contents in R2, one object per distinct content at
 * `site-files/<content hash>`, shared by every version and every site that
 * has that file. The hash is SHA-256 of the bytes (`hashSiteFileContent` in
 * site-publisher), sent by whoever sends the file; R2 checks it as the
 * content arrives, so the Worker never hashes a large body itself.
 */
const SITE_FILE_CONTENT_HASH_RULE = /^[0-9a-f]{64}$/;

export const siteFileContentHashSchema = z.string().regex(SITE_FILE_CONTENT_HASH_RULE, "Must be 64 lowercase hex characters");

/** A file sent as its raw bytes carries its content hash in this header. */
export const contentHashHeaderSchema = z.object({ "x-content-hash": siteFileContentHashSchema });

const SITE_FILE_CONTENTS_FOLDER = "site-files";

function siteFileContentKey(contentHash: string): string {
  return `${SITE_FILE_CONTENTS_FOLDER}/${contentHash}`;
}

/** Stores a file's content under its hash. R2 refuses content that doesn't match the hash. */
export async function storeSiteFileContent(
  siteFiles: R2Bucket,
  contentHash: string,
  fileContent: ReadableStream | Uint8Array | string,
): Promise<void> {
  await siteFiles.put(siteFileContentKey(contentHash), fileContent, { sha256: contentHash });
}

/** The content stored under the hash, or null when there is none. */
export function readSiteFileContent(siteFiles: R2Bucket, contentHash: string): Promise<R2ObjectBody | null> {
  return siteFiles.get(siteFileContentKey(contentHash));
}

/**
 * Headers on every site file the builder answers, by path or by hash: a
 * site's HTML or SVG opened from the builder never runs its scripts with
 * the builder's sign-in, and the browser keeps to the type it's given.
 */
export const SITE_FILE_SANDBOX_HEADERS = {
  "Content-Security-Policy": "sandbox",
  "X-Content-Type-Options": "nosniff",
} as const;
