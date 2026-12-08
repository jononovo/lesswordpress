import { z } from "zod";
import { refuseBuilderRequest } from "../builder-route-refusal";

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

/** R2's error code when an object's bytes don't match the checksum sent with them. */
const R2_CHECKSUM_MISMATCH_ERROR_CODE = "(10037)";

function siteFileContentKey(contentHash: string): string {
  return `${SITE_FILE_CONTENTS_FOLDER}/${contentHash}`;
}

/**
 * Stores a file's content under its hash. Contents are written once: one
 * already stored isn't written again. Content that doesn't match its hash
 * is refused (400) and nothing is stored.
 */
export async function storeSiteFileContent(
  siteFiles: R2Bucket,
  contentHash: string,
  fileContent: ReadableStream | Uint8Array | string,
): Promise<void> {
  const contentKey = siteFileContentKey(contentHash);
  if (await siteFiles.head(contentKey)) return;
  try {
    await siteFiles.put(contentKey, fileContent, { sha256: contentHash });
  } catch (putError) {
    if (putError instanceof Error && putError.message.includes(R2_CHECKSUM_MISMATCH_ERROR_CODE)) {
      refuseBuilderRequest(400, { error: "The file's content doesn't match its content hash." });
    }
    throw putError;
  }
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
