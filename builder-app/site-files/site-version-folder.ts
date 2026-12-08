import type { SiteFolder } from "../../site-renderer/site-folder";
import { requestSiteFileContent } from "./site-file-requests";

/** A file of a site version, as the builder API lists it. */
interface SiteVersionFile {
  path: string;
  contentHash: string;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * A site version as a site folder the renderer reads: the version's files,
 * fetched by content hash, with unsaved edits laid over them. An edit at a
 * path the version doesn't have reads and lists as a new file.
 */
export function siteVersionFolder(versionFiles: readonly SiteVersionFile[], unsavedEdits: ReadonlyMap<string, string>): SiteFolder {
  const contentHashesByPath = new Map(versionFiles.map((versionFile) => [versionFile.path, versionFile.contentHash]));
  const folderFilePaths = [...new Set([...contentHashesByPath.keys(), ...unsavedEdits.keys()])];

  function readSavedContent(path: string): Promise<Uint8Array> | null {
    const contentHash = contentHashesByPath.get(path);
    return contentHash === undefined ? null : requestSiteFileContent(contentHash);
  }

  return {
    async readTextFile(path) {
      const unsavedText = unsavedEdits.get(path);
      if (unsavedText !== undefined) return unsavedText;
      const savedContent = await readSavedContent(path);
      return savedContent && textDecoder.decode(savedContent);
    },
    async readBinaryFile(path) {
      const unsavedText = unsavedEdits.get(path);
      if (unsavedText !== undefined) return textEncoder.encode(unsavedText);
      return readSavedContent(path);
    },
    async listFilePaths(folderPath) {
      return folderFilePaths.filter((path) => path.startsWith(`${folderPath}/`));
    },
  };
}
