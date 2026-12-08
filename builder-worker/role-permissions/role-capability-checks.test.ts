import { describe, expect, it } from "vitest";
import {
  canDeleteFilePath,
  canOpenMasterFiles,
  canPublishDraft,
  canWriteFilePath,
  denyMessage,
  hasCapability,
} from "./role-capability-checks";
import { ROLE_PERMISSIONS } from "./role-permissions";

describe("what each role may do", () => {
  it("gives admins everything, editors the site work and news contributors news and images", () => {
    expect(hasCapability("admin", "members.manage")).toBe(true);
    expect(hasCapability("admin", "site.manage")).toBe(true);
    expect(hasCapability("editor", "version.publish")).toBe(true);
    expect(hasCapability("editor", "site.manage")).toBe(false);
    expect(hasCapability("editor", "members.manage")).toBe(false);
    expect(hasCapability("news-contributor", "news.create")).toBe(true);
    expect(hasCapability("news-contributor", "images.upload")).toBe(true);
    expect(hasCapability("news-contributor", "files.write")).toBe(false);
    expect(hasCapability("news-contributor", "version.publish")).toBe(false);
  });

  it("leaves only new news, image uploads and unlocking on a locked site, admins included", () => {
    expect(hasCapability("admin", "files.write", { siteLocked: true })).toBe(false);
    expect(hasCapability("admin", "version.publish", { siteLocked: true })).toBe(false);
    expect(hasCapability("admin", "site.manage", { siteLocked: true })).toBe(false);
    expect(hasCapability("admin", "news.create", { siteLocked: true })).toBe(true);
    expect(hasCapability("admin", "images.upload", { siteLocked: true })).toBe(true);
    expect(hasCapability("editor", "site.lock", { siteLocked: true })).toBe(true);
    expect(hasCapability("news-contributor", "site.lock", { siteLocked: true })).toBe(false);
  });

  it("lets news contributors write only under pages/news/, and nobody into the shared folders", () => {
    expect(canWriteFilePath("news-contributor", "pages/news/hello.md")).toBe(true);
    expect(canWriteFilePath("news-contributor", "pages/about.html")).toBe(false);
    expect(canWriteFilePath("news-contributor", "images/logo.png")).toBe(false);
    expect(canWriteFilePath("editor", "pages/about.html")).toBe(true);
    expect(canWriteFilePath("admin", "_general/viewer.js")).toBe(false);
    expect(canWriteFilePath("admin", "_platform/email-config.json")).toBe(false);
    expect(canWriteFilePath("admin", "pages/_general/notes.html")).toBe(true);
  });

  it("lets only files.delete delete, never in the shared folders", () => {
    expect(canDeleteFilePath("editor", "pages/news/hello.md")).toBe(true);
    expect(canDeleteFilePath("news-contributor", "pages/news/hello.md")).toBe(false);
    expect(canDeleteFilePath("admin", "_general/styles.base.css")).toBe(false);
  });

  it("keeps news writes open on a locked site and closes the rest", () => {
    expect(canWriteFilePath("admin", "pages/news/new.md", { siteLocked: true })).toBe(true);
    expect(canWriteFilePath("news-contributor", "pages/news/new.md", { siteLocked: true })).toBe(true);
    expect(canWriteFilePath("admin", "pages/index.html", { siteLocked: true })).toBe(false);
    expect(canDeleteFilePath("admin", "pages/news/new.md", { siteLocked: true })).toBe(false);
  });

  it("publishes drafts for roles with version.publish, on unlocked sites only", () => {
    expect(canPublishDraft("admin", { lockedAt: null })).toBe(true);
    expect(canPublishDraft("editor", { lockedAt: null })).toBe(true);
    expect(canPublishDraft("editor", { lockedAt: new Date() })).toBe(false);
    expect(canPublishDraft("news-contributor", { lockedAt: null })).toBe(false);
  });

  it("opens Master Files to admins only", () => {
    expect(canOpenMasterFiles("admin")).toBe(true);
    expect(canOpenMasterFiles("editor")).toBe(false);
    expect(canOpenMasterFiles("news-contributor")).toBe(false);
  });

  it("withholds Stitch's createFile from admins' and editors' agents only", () => {
    expect(ROLE_PERMISSIONS.admin.agentRestrictions).toEqual(["createFile"]);
    expect(ROLE_PERMISSIONS.editor.agentRestrictions).toEqual(["createFile"]);
    expect(ROLE_PERMISSIONS["news-contributor"].agentRestrictions).toEqual([]);
  });

  it("explains a refusal by the lock first, then by the role", () => {
    expect(denyMessage("admin", "files.write", { siteLocked: true })).toMatch(/^This site is locked/);
    expect(denyMessage("news-contributor", "files.write")).toBe(
      'Your role (News contributor) does not include the "files.write" capability.',
    );
  });
});
