import { count, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { siteVersionFilesTable } from "../../database/site-version-files-table";
import { sitesTable } from "../../database/sites-table";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import type { SignedInMember } from "../builder-worker-context";
import type { BuilderSite } from "../sites/site-records";
import {
  copySiteVersionStatements,
  createSiteVersionStatements,
  deleteSiteVersionStatement,
  findSiteVersion,
  makeSiteVersionId,
  type SiteVersionFile,
} from "./site-version-records";

/** Save backup: a copy of the live version's file list, one INSERT … SELECT. */
export async function backupLiveVersion(database: DrizzleD1Database, site: BuilderSite, signedInMember: SignedInMember): Promise<string> {
  const backupVersionId = makeSiteVersionId();
  const [liveFileCount] = await database
    .select({ files: count() })
    .from(siteVersionFilesTable)
    .where(eq(siteVersionFilesTable.versionId, site.liveVersion));
  await database.batch([
    ...copySiteVersionStatements(database, {
      siteId: site.id,
      fromVersionId: site.liveVersion,
      toVersionId: backupVersionId,
      kind: "backup",
      createdBy: signedInMember.email,
    }),
    auditLogEntryStatement(database, {
      actorEmail: signedInMember.email,
      action: "version.create",
      siteId: site.id,
      target: backupVersionId,
      metadata: { fromVersion: site.liveVersion, files: liveFileCount?.files ?? 0 },
    }),
  ]);
  return backupVersionId;
}

/**
 * Restore: an older version goes live again, as a new `restore` version
 * copied from it (one INSERT … SELECT), so the older one stays as it was.
 * The open draft, built on the version being replaced, is discarded.
 */
export async function restoreSiteVersion(
  database: DrizzleD1Database,
  site: BuilderSite,
  restoredVersionId: string,
  signedInMember: SignedInMember,
): Promise<string> {
  if (!(await findSiteVersion(database, site.id, restoredVersionId))) {
    refuseBuilderRequest(400, { error: `Version "${restoredVersionId}" does not exist` });
  }
  const liveVersionId = makeSiteVersionId();
  await database.batch([
    ...copySiteVersionStatements(database, {
      siteId: site.id,
      fromVersionId: restoredVersionId,
      toVersionId: liveVersionId,
      kind: "restore",
      createdBy: signedInMember.email,
    }),
    ...makeLiveStatements(database, site, liveVersionId),
    auditLogEntryStatement(database, {
      actorEmail: signedInMember.email,
      action: "version.restore",
      siteId: site.id,
      target: restoredVersionId,
      metadata: { liveVersion: liveVersionId, ...(site.draftVersion ? { discardedDraft: site.draftVersion } : {}) },
    }),
  ]);
  return liveVersionId;
}

/**
 * A site's files uploaded at once (a zip unzipped in the browser) become a
 * new version, which goes live straight away and discards the open draft,
 * as hosted LessWordPress's zip upload does.
 */
export async function createUploadedSiteVersion(
  database: DrizzleD1Database,
  site: BuilderSite,
  uploadedSiteFiles: SiteVersionFile[],
  signedInMember: SignedInMember,
): Promise<string> {
  const uploadedVersionId = makeSiteVersionId();
  await database.batch([
    ...createSiteVersionStatements(database, {
      siteId: site.id,
      versionId: uploadedVersionId,
      kind: "import",
      createdBy: signedInMember.email,
      files: uploadedSiteFiles,
    }),
    ...makeLiveStatements(database, site, uploadedVersionId),
    auditLogEntryStatement(database, {
      actorEmail: signedInMember.email,
      action: "version.upload",
      siteId: site.id,
      target: uploadedVersionId,
      metadata: { files: uploadedSiteFiles.length, ...(site.draftVersion ? { discardedDraft: site.draftVersion } : {}) },
    }),
  ]);
  return uploadedVersionId;
}

/** Puts a version live and discards the open draft. */
function makeLiveStatements(database: DrizzleD1Database, site: BuilderSite, liveVersionId: string) {
  return [
    database.update(sitesTable).set({ liveVersion: liveVersionId, draftVersion: null, updatedAt: new Date() }).where(eq(sitesTable.id, site.id)),
    ...(site.draftVersion ? [deleteSiteVersionStatement(database, site.draftVersion)] : []),
  ];
}
