import { publishedSiteFileExtension } from "./published-site-file-content-types";

/**
 * A site file's content hash: SHA-256 of its bytes, in hex. The builder
 * keeps each distinct content in R2 under it, and R2 checks it as the
 * content arrives, so a wrong hash is refused rather than stored.
 */
export async function hashSiteFileContent(fileContent: Uint8Array): Promise<string> {
  // A file's bytes are never in shared memory, which is all digest() refuses.
  return toHex(await crypto.subtle.digest("SHA-256", fileContent as Uint8Array<ArrayBuffer>));
}

/**
 * The hash Cloudflare's Direct Upload knows a published file by: the first
 * 32 hex characters of SHA-256 over the file's content hash and extension
 * (its extension sets its content type). It comes from the content hash
 * alone, so a site's manifest can be listed without reading its files.
 */
export async function publishedSiteAssetHash(siteFileContentHash: string, sitePath: string): Promise<string> {
  const assetKey = new TextEncoder().encode(siteFileContentHash + publishedSiteFileExtension(sitePath));
  return toHex(await crypto.subtle.digest("SHA-256", assetKey)).slice(0, 32);
}

function toHex(digest: ArrayBuffer): string {
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
