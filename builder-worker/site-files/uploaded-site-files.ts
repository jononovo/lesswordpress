import { z } from "zod";
import { siteFileContentHashSchema } from "./site-file-contents";
import { siteFilePathSchema } from "./site-file-path-schema";
import { MAX_UPLOADED_SITE_BYTES, MAX_UPLOADED_SITE_FILE_BYTES, MAX_UPLOADED_SITE_FILES } from "./uploaded-site-file-limits";

/**
 * A whole site's files sent at once, which the browser unzips and uploads
 * one by one, then lists to make a new site or a new version, within the
 * limits in `uploaded-site-file-limits.ts`.
 */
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
