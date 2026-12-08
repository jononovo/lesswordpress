import { and, eq, isNull } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { sitesTable } from "../../database/sites-table";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import type { SignedInMember } from "../builder-worker-context";
import { canPublishDraft } from "../role-permissions/role-capability-checks";
import { findBuilderSite, type BuilderSite } from "../sites/site-records";
import { countLiveVersionChangeStatement } from "./live-version-changes";
import { copySiteVersionStatements, deleteSiteVersionStatement, makeSiteVersionId } from "./site-version-records";

/** The version the builder shows and edits: the draft when there is one, else the live version. */
export function editableVersion(site: BuilderSite): string {
  return site.draftVersion ?? site.liveVersion;
}

/** Where one builder write goes. */
export interface SiteWriteTarget {
  /** The draft; or the live version, plus the draft when one is open. */
  versionIds: string[];
  /** The draft the change waits in for Publish; null when it went live. */
  draftVersion: string | null;
}

/**
 * Where a member's write goes, as hosted LessWordPress decides it: someone
 * who can publish writes into the draft, which their first write after a
 * publish opens as a copy of the live version, and the change waits there
 * for Publish. Someone who can't publish here (a news contributor, or
 * anyone on a locked site) writes to the live version, and into the open
 * draft too, so publishing it keeps the change.
 */
export async function findSiteWriteTarget(
  database: DrizzleD1Database,
  site: BuilderSite,
  signedInMember: SignedInMember,
): Promise<SiteWriteTarget> {
  if (!canPublishDraft(signedInMember.role, site)) {
    return { versionIds: site.draftVersion ? [site.liveVersion, site.draftVersion] : [site.liveVersion], draftVersion: null };
  }
  const draftVersion = site.draftVersion ?? (await openSiteDraft(database, site, signedInMember.email));
  return { versionIds: [draftVersion], draftVersion };
}

/**
 * For a write's batch: counts it as a change to the live version when it
 * goes there, so the site shows it isn't online yet. A write into the
 * draft counts once Publish makes the draft live.
 */
export function countLiveVersionWriteStatements(database: DrizzleD1Database, siteId: string, writeTarget: SiteWriteTarget) {
  return writeTarget.draftVersion === null ? [countLiveVersionChangeStatement(database, siteId)] : [];
}

/**
 * Opens the site's draft as a copy of its live version: one batch that
 * copies the live version's file list. When another request opened a draft
 * first, that one is kept and this copy is dropped.
 */
async function openSiteDraft(database: DrizzleD1Database, site: BuilderSite, openedBy: string): Promise<string> {
  const draftVersionId = makeSiteVersionId();
  const [, , draftPointerUpdate] = await database.batch([
    ...copySiteVersionStatements(database, {
      siteId: site.id,
      fromVersionId: site.liveVersion,
      toVersionId: draftVersionId,
      kind: "draft",
      createdBy: openedBy,
    }),
    database
      .update(sitesTable)
      .set({ draftVersion: draftVersionId, updatedAt: new Date() })
      .where(and(eq(sitesTable.id, site.id), isNull(sitesTable.draftVersion))),
  ]);
  if (draftPointerUpdate.meta.changes === 0) {
    await database.batch([deleteSiteVersionStatement(database, draftVersionId)]);
    const openedDraft = (await findBuilderSite(database, site.id))?.draftVersion;
    if (!openedDraft) throw new Error(`The draft of ${site.id} was opened and closed while a write waited`);
    return openedDraft;
  }
  await auditLogEntryStatement(database, {
    actorEmail: openedBy,
    action: "version.create",
    siteId: site.id,
    target: draftVersionId,
    metadata: { fromVersion: site.liveVersion, kind: "draft" },
  });
  return draftVersionId;
}
