const CONTENT_TYPES_BY_FILE_EXTENSION: Record<string, string> = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  mp4: "video/mp4",
  webm: "video/webm",
  mp3: "audio/mpeg",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** File extension without the dot, lower-cased; "" when the last path segment has none. */
export function publishedSiteFileExtension(sitePath: string): string {
  const lastPathSegment = sitePath.slice(sitePath.lastIndexOf("/") + 1);
  const extensionDotIndex = lastPathSegment.lastIndexOf(".");
  return extensionDotIndex > 0 ? lastPathSegment.slice(extensionDotIndex + 1).toLowerCase() : "";
}

/** The Content-Type Cloudflare stores with an uploaded file and serves it with. */
export function publishedSiteFileContentType(sitePath: string): string {
  // "application/null" tells Cloudflare to send no Content-Type header.
  return CONTENT_TYPES_BY_FILE_EXTENSION[publishedSiteFileExtension(sitePath)] ?? "application/null";
}
