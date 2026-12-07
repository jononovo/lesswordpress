/**
 * A site folder, as the renderer reads it: one site's files in the
 * LessWordPress layout (`config.json`, `header.html`, `pages/`, `images/`,
 * …). Paths are relative to the site folder and use `/`, for example
 * `pages/news/hello.md`.
 *
 * The renderer runs in the browser, in Node and in Workers, so it never
 * touches a file system itself: whoever calls it reads the folder their
 * own way and hands it over through this.
 */
export interface SiteFolder {
  /** The file as UTF-8 text, or null when the folder has no such file. */
  readTextFile(path: string): Promise<string | null>;
  /** The file's bytes, or null when the folder has no such file. */
  readBinaryFile(path: string): Promise<Uint8Array | null>;
  /** Every file under `folderPath`, at any depth, as paths relative to the site folder. */
  listFilePaths(folderPath: string): Promise<string[]>;
}
