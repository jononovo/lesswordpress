import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { SiteFolder } from "../site-renderer/site-folder";

/** A site folder on disk, for the renderer. Hidden files such as .DS_Store are left out. */
export function openDiskSiteFolder(siteFolderPath: string): SiteFolder {
  return {
    async readTextFile(sitePath) {
      return readSiteFile(siteFolderPath, sitePath, (fileBuffer) => fileBuffer.toString("utf8"));
    },
    async readBinaryFile(sitePath) {
      return readSiteFile(siteFolderPath, sitePath, (fileBuffer) => new Uint8Array(fileBuffer));
    },
    async listFilePaths(folderPath) {
      try {
        const folderEntries = await readdir(join(siteFolderPath, folderPath), { recursive: true, withFileTypes: true });
        return folderEntries
          .filter((folderEntry) => folderEntry.isFile() && !folderEntry.name.startsWith("."))
          .map((folderEntry) => relative(siteFolderPath, join(folderEntry.parentPath, folderEntry.name)).split(sep).join("/"));
      } catch (listError) {
        if (isMissingPath(listError)) return [];
        throw listError;
      }
    },
  };
}

async function readSiteFile<FileContent>(
  siteFolderPath: string,
  sitePath: string,
  decodeFile: (fileBuffer: Buffer) => FileContent,
): Promise<FileContent | null> {
  try {
    return decodeFile(await readFile(join(siteFolderPath, sitePath)));
  } catch (readError) {
    if (isMissingPath(readError)) return null;
    throw readError;
  }
}

function isMissingPath(fileSystemError: unknown): boolean {
  const errorCode = (fileSystemError as { code?: string }).code;
  return errorCode === "ENOENT" || errorCode === "ENOTDIR";
}
