import { z } from "zod";
import { SITE_FILE_CONTENT_HASH_RULE } from "./site-file-contents";
import { siteFilePathSchema } from "./site-file-paths";

/**
 * A whole site's files sent at once, which the browser unzips and uploads
 * one by one, then lists to make a new site or a new version. Capped as
 * hosted LessWordPress caps a site zip: 1000 files, 25 MB each, 200 MB in all.
 */
export const MAX_UPLOADED_SITE_FILE_BYTES = 25 * 1024 * 1024;
const MAX_UPLOADED_SITE_FILES = 1000;
const MAX_UPLOADED_SITE_BYTES = 200 * 1024 * 1024;

export const siteFileContentHashSchema = z.string().regex(SITE_FILE_CONTENT_HASH_RULE, "Must be 32 lowercase hex characters");

export const uploadedSiteFilesSchema = z
  .array(
    z.object({
      filePath: siteFilePathSchema,
      contentHash: siteFileContentHashSchema,
      size: z.number().int().min(0).max(MAX_UPLOADED_SITE_FILE_BYTES),
    }),
  )
  .min(1, "No readable files")
  .max(MAX_UPLOADED_SITE_FILES)
  .refine(
    (uploadedSiteFiles) => new Set(uploadedSiteFiles.map((uploadedSiteFile) => uploadedSiteFile.filePath)).size === uploadedSiteFiles.length,
    "Two files have the same path",
  )
  .refine(
    (uploadedSiteFiles) => uploadedSiteFiles.reduce((totalBytes, uploadedSiteFile) => totalBytes + uploadedSiteFile.size, 0) <= MAX_UPLOADED_SITE_BYTES,
    `The files add up to more than ${MAX_UPLOADED_SITE_BYTES / (1024 * 1024)} MB`,
  );

/** No home page, so the site might not show anything; it's still made, as hosted LessWordPress does. */
export function uploadedSiteFilesWarnings(uploadedSiteFiles: { filePath: string }[]): string[] {
  const hasHomePage = uploadedSiteFiles.some(
    (uploadedSiteFile) => uploadedSiteFile.filePath === "pages/index.html" || uploadedSiteFile.filePath === "pages/index.md",
  );
  return hasHomePage ? [] : ["No index.html or index.md file detected. This site might not render."];
}
