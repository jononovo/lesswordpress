import { refuseBuilderRequest } from "../builder-route-refusal";

/**
 * The size of a file sent as the request body, from its Content-Length. The
 * body goes on to R2 as a stream, which needs its length; the Worker never
 * reads it to count. A body without a length is refused (411), as is one
 * over the limit (413).
 */
export function requireSiteFileUploadSize(request: Request, maxFileBytes: number): number {
  const contentLength = request.headers.get("content-length");
  const fileSize = contentLength === null ? Number.NaN : Number(contentLength);
  if (!Number.isSafeInteger(fileSize) || fileSize < 0) {
    refuseBuilderRequest(411, { error: "Send the file with its Content-Length." });
  }
  if (fileSize > maxFileBytes) {
    refuseBuilderRequest(413, { error: `File exceeds ${(maxFileBytes / (1024 * 1024)).toFixed(0)} MB limit` });
  }
  return fileSize;
}
