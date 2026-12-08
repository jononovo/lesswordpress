import type { DrizzleD1Database } from "drizzle-orm/d1";
import { refuseBuilderRequest } from "../builder-route-refusal";
import type { SignedInMember } from "../builder-worker-context";
import { findSiteVersionFile } from "../site-files/site-version-file-records";
import { findSiteVersion } from "../site-versions/site-version-records";
import { findBuilderSite, type BuilderSite } from "../sites/site-records";
import { canDeleteFilePath, canOpenMasterFiles, canWriteFilePath, denyMessage, hasCapability } from "./role-capability-checks";
import type { Capability } from "./role-permissions";

/**
 * The checks builder routes make after sign-in, as hosted LessWordPress's
 * `builder-route.ts` gates: the site, the lock, the role's capability and
 * the path being written or deleted. Each one ends the request with the
 * hosted status and `{ error, message }` when it fails.
 */

/**
 * The role must have the capability, whatever a site's lock says: routes
 * that don't act on one site (creating sites, members), and publishing a
 * site's live version.
 */
export function requireMemberCapability(signedInMember: SignedInMember, capability: Capability): void {
  if (!hasCapability(signedInMember.role, capability)) {
    refuseBuilderRequest(403, { error: "forbidden", message: denyMessage(signedInMember.role, capability) });
  }
}

/** Every route under `/sites/:siteId`: the site, or 404. */
export async function requireBuilderSite(database: DrizzleD1Database, siteId: string): Promise<BuilderSite> {
  const site = await findBuilderSite(database, siteId);
  if (!site) refuseBuilderRequest(404, { error: "Site not found" });
  return site;
}

/** One of the site's versions, or 404. */
export async function requireSiteVersion(database: DrizzleD1Database, site: BuilderSite, versionId: string): Promise<string> {
  if (!(await findSiteVersion(database, site.id, versionId))) refuseBuilderRequest(404, { error: `Version "${versionId}" does not exist` });
  return versionId;
}

/** The capability on this site; a locked site leaves only the lock-bypass capabilities. */
export function requireSiteCapability(signedInMember: SignedInMember, site: BuilderSite, capability: Capability): void {
  const siteLocked = site.lockedAt !== null;
  if (!hasCapability(signedInMember.role, capability, { siteLocked })) {
    refuseBuilderRequest(403, { error: "forbidden", message: denyMessage(signedInMember.role, capability, { siteLocked }) });
  }
}

export interface SiteWriteGate {
  /** The file the request writes. On a locked site, only a new file under `pages/news/` may be written. */
  filePath?: string;
  /** The file the request deletes. A locked site refuses every delete. */
  deleteFilePath?: string;
}

/**
 * Every route that changes a site's content. A locked site answers 423
 * unless the request writes a new file under `pages/news/`; then the role
 * must be allowed to write or delete the path.
 */
export async function requireWritableSite(
  database: DrizzleD1Database,
  signedInMember: SignedInMember,
  site: BuilderSite,
  siteWriteGate: SiteWriteGate = {},
): Promise<void> {
  const siteLocked = site.lockedAt !== null;
  if (siteLocked && !(await isNewNewsFile(database, site, siteWriteGate.filePath))) {
    refuseBuilderRequest(423, {
      error: "site_locked",
      message: "This site is locked. Unlock from the dashboard to edit. New files under pages/news/ are still allowed.",
    });
  }
  if (siteWriteGate.filePath && !canWriteFilePath(signedInMember.role, siteWriteGate.filePath, { siteLocked })) {
    refuseBuilderRequest(403, { error: "forbidden", message: denyMessage(signedInMember.role, "files.write", { siteLocked }) });
  }
  if (siteWriteGate.deleteFilePath && !canDeleteFilePath(signedInMember.role, siteWriteGate.deleteFilePath, { siteLocked })) {
    refuseBuilderRequest(403, { error: "forbidden", message: denyMessage(signedInMember.role, "files.delete", { siteLocked }) });
  }
}

/** Master Files: admins only, as hosted LessWordPress's platform admins. */
export function requireAdminMember(signedInMember: SignedInMember): void {
  if (!canOpenMasterFiles(signedInMember.role)) {
    refuseBuilderRequest(403, { error: "forbidden", message: "Only admins can open Master Files." });
  }
}

/** A path under `pages/news/` that the live version doesn't have yet: the lock lets it be created. */
async function isNewNewsFile(database: DrizzleD1Database, site: BuilderSite, filePath: string | undefined): Promise<boolean> {
  if (!filePath?.startsWith("pages/news/")) return false;
  return !(await findSiteVersionFile(database, site.liveVersion, filePath));
}
