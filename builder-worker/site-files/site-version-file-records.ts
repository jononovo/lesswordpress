import { and, asc, eq, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { siteVersionFilesTable } from "../../database/site-version-files-table";
import type { SiteVersionFile } from "../site-versions/site-version-records";

const siteVersionFileColumns = {
  filePath: siteVersionFilesTable.filePath,
  contentHash: siteVersionFilesTable.contentHash,
  size: siteVersionFilesTable.size,
};

/** Every file in the version, by path. */
export function listSiteVersionFiles(database: DrizzleD1Database, versionId: string): Promise<SiteVersionFile[]> {
  return database
    .select(siteVersionFileColumns)
    .from(siteVersionFilesTable)
    .where(eq(siteVersionFilesTable.versionId, versionId))
    .orderBy(asc(siteVersionFilesTable.filePath));
}

/**
 * The files under a folder of the version, at any depth, by path. Matched
 * with GLOB, which minds case as paths do. `folderPath` is a fixed folder
 * such as `images`, without GLOB's special characters.
 */
export function listSiteVersionFilesInFolder(
  database: DrizzleD1Database,
  versionId: string,
  folderPath: string,
): Promise<SiteVersionFile[]> {
  return database
    .select(siteVersionFileColumns)
    .from(siteVersionFilesTable)
    .where(and(eq(siteVersionFilesTable.versionId, versionId), sql`${siteVersionFilesTable.filePath} GLOB ${`${folderPath}/*`}`))
    .orderBy(asc(siteVersionFilesTable.filePath));
}

export async function findSiteVersionFile(
  database: DrizzleD1Database,
  versionId: string,
  filePath: string,
): Promise<SiteVersionFile | undefined> {
  const [siteVersionFile] = await database
    .select(siteVersionFileColumns)
    .from(siteVersionFilesTable)
    .where(and(eq(siteVersionFilesTable.versionId, versionId), eq(siteVersionFilesTable.filePath, filePath)))
    .limit(1);
  return siteVersionFile;
}

/** Puts the file in the version, replacing the file at that path if there is one. */
export function saveSiteVersionFileStatement(database: DrizzleD1Database, versionId: string, siteVersionFile: SiteVersionFile) {
  return database
    .insert(siteVersionFilesTable)
    .values({ versionId, ...siteVersionFile })
    .onConflictDoUpdate({
      target: [siteVersionFilesTable.versionId, siteVersionFilesTable.filePath],
      set: { contentHash: siteVersionFile.contentHash, size: siteVersionFile.size },
    });
}

export function deleteSiteVersionFileStatement(database: DrizzleD1Database, versionId: string, filePath: string) {
  return database
    .delete(siteVersionFilesTable)
    .where(and(eq(siteVersionFilesTable.versionId, versionId), eq(siteVersionFilesTable.filePath, filePath)));
}

/** Moves a file to a new path in the version; its content stays where it is. */
export function moveSiteVersionFileStatement(
  database: DrizzleD1Database,
  versionId: string,
  fromFilePath: string,
  toFilePath: string,
) {
  return database
    .update(siteVersionFilesTable)
    .set({ filePath: toFilePath })
    .where(and(eq(siteVersionFilesTable.versionId, versionId), eq(siteVersionFilesTable.filePath, fromFilePath)));
}
