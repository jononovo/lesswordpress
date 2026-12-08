import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { siteVersionsTable } from "../../database/site-versions-table";
import { sitesTable } from "../../database/sites-table";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import type { SignedInMember } from "../builder-worker-context";
import type { BuilderSite } from "../sites/site-records";
import { countLiveVersionChangeStatement } from "./live-version-changes";
import { deleteSiteVersionStatement } from "./site-version-records";

/** Publish: the draft becomes the live version, and is marked a published draft. Answers the new live version. */
export async function publishSiteDraft(database: DrizzleD1Database, site: BuilderSite, signedInMember: SignedInMember): Promise<string> {
  const draftVersionId = requireOpenDraft(site);
  await database.batch([
    database.update(sitesTable).set({ liveVersion: draftVersionId, draftVersion: null, updatedAt: new Date() }).where(eq(sitesTable.id, site.id)),
    countLiveVersionChangeStatement(database, site.id),
    database.update(siteVersionsTable).set({ kind: "publish" }).where(eq(siteVersionsTable.id, draftVersionId)),
    auditLogEntryStatement(database, {
      actorEmail: signedInMember.email,
      action: "version.publish",
      siteId: site.id,
      target: draftVersionId,
      metadata: null,
    }),
  ]);
  return draftVersionId;
}

/** Discard: the draft and its file list are deleted; the live version doesn't change. */
export async function discardSiteDraft(database: DrizzleD1Database, site: BuilderSite, signedInMember: SignedInMember): Promise<void> {
  const draftVersionId = requireOpenDraft(site);
  await database.batch([
    database.update(sitesTable).set({ draftVersion: null, updatedAt: new Date() }).where(eq(sitesTable.id, site.id)),
    deleteSiteVersionStatement(database, draftVersionId),
    auditLogEntryStatement(database, {
      actorEmail: signedInMember.email,
      action: "version.discard",
      siteId: site.id,
      target: draftVersionId,
      metadata: null,
    }),
  ]);
}

function requireOpenDraft(site: BuilderSite): string {
  if (!site.draftVersion) refuseBuilderRequest(409, { error: "There are no unpublished changes." });
  return site.draftVersion;
}
