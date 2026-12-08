import { publishedSiteFileExtension } from "../../site-publisher/published-site-file-content-types";

/**
 * How big a site file the builder saves, as hosted LessWordPress allows:
 * text up to 2 MB, anything else up to 15 MB. The builder app's Upload
 * button states the limit, so this file stays free of zod.
 */
const TEXT_SITE_FILE_EXTENSIONS = new Set(["html", "htm", "css", "js", "json", "md", "txt", "svg"]);
const MAX_TEXT_SITE_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_BINARY_SITE_FILE_BYTES = 15 * 1024 * 1024;

/** The largest file the builder saves at this path: 2 MB for text, 15 MB for anything else. */
export function maxSiteFileBytes(filePath: string): number {
  return TEXT_SITE_FILE_EXTENSIONS.has(publishedSiteFileExtension(filePath)) ? MAX_TEXT_SITE_FILE_BYTES : MAX_BINARY_SITE_FILE_BYTES;
}
