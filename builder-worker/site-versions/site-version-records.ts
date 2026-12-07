import { and, desc, eq, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { siteVersionFilesTable } from "../../database/site-version-files-table";
import { siteVersionsTable, type SiteVersionKind, type SiteVersionRecord } from "../../database/site-versions-table";

/** A file in a version: its path, and the hash and size of its content (stored in R2 by `site-file-contents.ts`). */
export interface SiteVersionFile {
  filePath: string;
  contentHash: string;
  size: number;
}

/** Version ids as accepted from requests: letters, digits, `.`, `_` and `-`, as hosted LessWordPress allows. */
export const SITE_VERSION_ID_RULE = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * A new version id: `version-<creation time>-<random>`. Hosted LessWordPress
 * names its version folders `version-<creation time>`; the random part keeps
 * ids unique across sites, since all versions share one table.
 */
export function makeSiteVersionId(): string {
  const creationTime = new Date().toISOString().replace(/[:.]/g, "-");
  const randomPart = [...crypto.getRandomValues(new Uint8Array(3))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `version-${creationTime}-${randomPart}`;
}

/**
 * Statements for one D1 batch that add a version holding the same files as
 * another: a draft, a backup or a restore. A single INSERT … SELECT copies
 * the file list; no file content is touched.
 */
export function copySiteVersionStatements(
  database: DrizzleD1Database,
  versionCopy: { siteId: string; fromVersionId: string; toVersionId: string; kind: SiteVersionKind; createdBy: string },
) {
  return [
    database.insert(siteVersionsTable).values({
      id: versionCopy.toVersionId,
      siteId: versionCopy.siteId,
      kind: versionCopy.kind,
      createdBy: versionCopy.createdBy,
    }),
    database.insert(siteVersionFilesTable).select(
      database
        .select({
          versionId: sql<string>`${versionCopy.toVersionId}`.as("version_id"),
          filePath: siteVersionFilesTable.filePath,
          contentHash: siteVersionFilesTable.contentHash,
          size: siteVersionFilesTable.size,
        })
        .from(siteVersionFilesTable)
        .where(eq(siteVersionFilesTable.versionId, versionCopy.fromVersionId)),
    ),
  ] as const;
}

/**
 * Statements for one D1 batch that add a version with the listed files,
 * whose contents are already stored: a site made from the template, or
 * files imported in the browser. The list goes in as one JSON parameter,
 * so a thousand files are still one statement.
 */
export function createSiteVersionStatements(
  database: DrizzleD1Database,
  newVersion: { siteId: string; versionId: string; kind: SiteVersionKind; createdBy: string; files: SiteVersionFile[] },
) {
  return [
    database.insert(siteVersionsTable).values({
      id: newVersion.versionId,
      siteId: newVersion.siteId,
      kind: newVersion.kind,
      createdBy: newVersion.createdBy,
    }),
    database.insert(siteVersionFilesTable).select(
      sql`SELECT ${newVersion.versionId}, json_extract(value, '$.filePath'), json_extract(value, '$.contentHash'), json_extract(value, '$.size') FROM json_each(${JSON.stringify(newVersion.files)})`,
    ),
  ] as const;
}

/** Deletes a version; its file list goes with it. The contents stay in R2, where other versions may share them. */
export function deleteSiteVersionStatement(database: DrizzleD1Database, versionId: string) {
  return database.delete(siteVersionsTable).where(eq(siteVersionsTable.id, versionId));
}

/** The site's versions, newest first. */
export function listSiteVersions(database: DrizzleD1Database, siteId: string): Promise<SiteVersionRecord[]> {
  return database
    .select()
    .from(siteVersionsTable)
    .where(eq(siteVersionsTable.siteId, siteId))
    .orderBy(desc(siteVersionsTable.createdAt), desc(siteVersionsTable.id));
}

export async function findSiteVersion(
  database: DrizzleD1Database,
  siteId: string,
  versionId: string,
): Promise<SiteVersionRecord | undefined> {
  const [siteVersion] = await database
    .select()
    .from(siteVersionsTable)
    .where(and(eq(siteVersionsTable.siteId, siteId), eq(siteVersionsTable.id, versionId)))
    .limit(1);
  return siteVersion;
}
