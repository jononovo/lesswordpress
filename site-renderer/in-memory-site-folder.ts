import type { SiteFolder } from "./site-folder";

/**
 * A site folder held in memory: text files as strings, other files (images,
 * documents) as bytes, keyed by their path in the folder.
 */
export function createInMemorySiteFolder(files: Record<string, string | Uint8Array>): SiteFolder {
  return {
    async readTextFile(path) {
      const content = files[path];
      return typeof content === "string" ? content : null;
    },
    async readBinaryFile(path) {
      const content = files[path];
      return content instanceof Uint8Array ? content : null;
    },
    async listFilePaths(folderPath) {
      return Object.keys(files).filter((path) => path.startsWith(`${folderPath}/`));
    },
  };
}
