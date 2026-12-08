import { z } from "zod";
import { publishedSiteFileExtension } from "../../site-publisher/published-site-file-content-types";

/** The kinds of file a site may hold, as hosted LessWordPress allows: web files, images, video, fonts and documents for visitors. */
const ALLOWED_SITE_FILE_EXTENSIONS = new Set([
  "html",
  "htm",
  "css",
  "js",
  "json",
  "md",
  "txt",
  "svg",
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "avif",
  "ico",
  "mp4",
  "webm",
  "woff",
  "woff2",
  "ttf",
  "otf",
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
]);

const MAX_SITE_FILE_PATH_LENGTH = 256;

/**
 * A site file's path as the builder keeps it (`pages/index.html`), by
 * hosted LessWordPress's rules: letters, digits, `.`, `_`, `-`, `/` and
 * spaces, at most 256 characters, no `..` folder step, and an allowed
 * extension. Or why the path can't be a site file.
 */
export function checkSiteFilePath(inputPath: string): { filePath: string } | { pathProblem: string } {
  let filePath = inputPath.trim();
  if (!filePath) return { pathProblem: "Path is required" };
  if (filePath.startsWith("/")) filePath = filePath.slice(1);
  if (filePath.length > MAX_SITE_FILE_PATH_LENGTH) return { pathProblem: "Path too long" };
  if (filePath.split("/").includes("..") || filePath.includes("\\") || filePath.includes("//")) {
    return { pathProblem: "Path contains illegal segments" };
  }
  if (!/^[a-zA-Z0-9._\-/ ]+$/.test(filePath)) return { pathProblem: "Path contains illegal characters" };
  const fileExtension = publishedSiteFileExtension(filePath);
  if (!ALLOWED_SITE_FILE_EXTENSIONS.has(fileExtension)) return { pathProblem: `File extension .${fileExtension} is not allowed` };
  return { filePath };
}

/** A site file path in a request, checked by `checkSiteFilePath` and given without a leading slash. */
export const siteFilePathSchema = z.string().transform((inputPath, transformContext) => {
  const checkedPath = checkSiteFilePath(inputPath);
  if ("pathProblem" in checkedPath) {
    transformContext.addIssue({ code: "custom", message: checkedPath.pathProblem });
    return z.NEVER;
  }
  return checkedPath.filePath;
});
