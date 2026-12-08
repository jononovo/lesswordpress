import type { MemberRole } from "../../database/users-table";
import { LOCK_BYPASS, ROLE_PERMISSIONS, type Capability } from "./role-permissions";

export interface CapabilityContext {
  /** The site the change is on is locked. */
  siteLocked?: boolean;
}

/**
 * Site files never written or deleted through a site's routes, as in hosted
 * LessWordPress: a downloaded site's `_general/` folder is the offline
 * viewer, which an upload leaves out.
 */
const SHARED_FOLDERS = ["_general", "_platform"];

/** Does the role have the capability? On a locked site only `LOCK_BYPASS` capabilities work, for every role. */
export function hasCapability(role: MemberRole, capability: Capability, capabilityContext: CapabilityContext = {}): boolean {
  if (capabilityContext.siteLocked && !LOCK_BYPASS.includes(capability)) return false;
  const grantedCapabilities = ROLE_PERMISSIONS[role].can;
  return grantedCapabilities.includes("*") || grantedCapabilities.includes(capability);
}

/**
 * May the role write this site file? `files.write` covers every path
 * outside the shared folders; `news.create` covers `pages/news/` too, for
 * new files only, which the route checks since it knows what exists.
 */
export function canWriteFilePath(role: MemberRole, filePath: string, capabilityContext: CapabilityContext = {}): boolean {
  if (isSharedFolderPath(filePath)) return false;
  if (filePath.startsWith("pages/news/")) {
    return hasCapability(role, "files.write", capabilityContext) || hasCapability(role, "news.create", capabilityContext);
  }
  return hasCapability(role, "files.write", capabilityContext);
}

export function canDeleteFilePath(role: MemberRole, filePath: string, capabilityContext: CapabilityContext = {}): boolean {
  if (isSharedFolderPath(filePath)) return false;
  return hasCapability(role, "files.delete", capabilityContext);
}

/**
 * Can the role publish the site's draft now? A locked site refuses it. A
 * person who can't publish saves straight to the live version (see
 * `site-write-target.ts`).
 */
export function canPublishDraft(role: MemberRole, site: { lockedAt: Date | null }): boolean {
  return hasCapability(role, "version.publish", { siteLocked: site.lockedAt !== null });
}

/** Master Files, the files every site shares, are for admins, as hosted's are for its platform admins. */
export function canOpenMasterFiles(role: MemberRole): boolean {
  return role === "admin";
}

export function roleLabel(role: MemberRole): string {
  if (role === "news-contributor") return "News contributor";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

/** Why the role can't do it: the lock, or the role. */
export function denyMessage(role: MemberRole, capability: Capability, capabilityContext: CapabilityContext = {}): string {
  if (capabilityContext.siteLocked && !LOCK_BYPASS.includes(capability)) {
    return "This site is locked. An admin or editor must unlock it first. (New files under pages/news/ and image uploads are still allowed.)";
  }
  return `Your role (${roleLabel(role)}) does not include the "${capability}" capability.`;
}

function isSharedFolderPath(filePath: string): boolean {
  return SHARED_FOLDERS.some((sharedFolder) => filePath.startsWith(`${sharedFolder}/`));
}
