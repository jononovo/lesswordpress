import type { MemberRole } from "../../database/users-table";

/**
 * What the builder checks before a change, as hosted LessWordPress names it:
 *
 * - `*`: every capability (admins);
 * - `files.write` / `files.delete`: write or delete any site file outside `_general/` and `_platform/`;
 * - `news.create`: create a new file under `pages/news/` (not edit or replace one);
 * - `images.upload` / `images.delete`: upload or delete images;
 * - `site.lock`: lock or unlock a site;
 * - `site.manage`: create, import, delete sites, upload site files as a new version, connect and remove domains;
 * - `version.bump`: save a backup version;
 * - `version.restore`: put an older version back;
 * - `version.publish`: publish the draft or discard it; without it, a person's saves go live straight away.
 *   It also uploads the site to Cloudflare (put it online, share a preview), which a locked site still allows;
 * - `members.manage`: add members, change their roles, remove them.
 */
export const CAPABILITIES = [
  "*",
  "files.write",
  "files.delete",
  "news.create",
  "images.upload",
  "images.delete",
  "site.lock",
  "site.manage",
  "version.bump",
  "version.restore",
  "version.publish",
  "members.manage",
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/** The capabilities that still work on a locked site. The lock applies to everyone, admins included. */
export const LOCK_BYPASS: readonly Capability[] = ["news.create", "images.upload", "site.lock"];

/** Stitch's tools, which a role's agent can be denied. */
export const AGENT_TOOL_NAMES = ["readFile", "editFile", "replaceInFile", "createFile", "askChoice"] as const;

export type AgentToolName = (typeof AGENT_TOOL_NAMES)[number];

export interface RolePermissions {
  can: readonly Capability[];
  /** Tools Stitch doesn't get when acting for this role. They only narrow what the role can do. */
  agentRestrictions: readonly AgentToolName[];
}

/** What each role may do: hosted LessWordPress's default table, kept in the code rather than in storage. */
export const ROLE_PERMISSIONS: Record<MemberRole, RolePermissions> = {
  admin: {
    can: ["*"],
    // An admin's agent can't create files; the admin still can, in the file tree.
    agentRestrictions: ["createFile"],
  },
  editor: {
    can: [
      "files.write",
      "files.delete",
      "images.upload",
      "images.delete",
      "site.lock",
      "version.bump",
      "version.restore",
      "version.publish",
    ],
    agentRestrictions: ["createFile"],
  },
  "news-contributor": {
    can: ["news.create", "images.upload"],
    // Already narrow: only new files under pages/news/.
    agentRestrictions: [],
  },
};
