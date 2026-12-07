import { HTTPException } from "hono/http-exception";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sitesTable } from "../../database/sites-table";
import { startBuilderPlatformForTests, type BuilderPlatformForTests } from "../builder-platform-for-tests";
import type { SignedInMember } from "../builder-worker-context";
import { createSiteVersionStatements, makeSiteVersionId } from "../site-versions/site-version-records";
import type { BuilderSite } from "../sites/site-records";
import {
  requireAdminMember,
  requireBuilderSite,
  requireMemberCapability,
  requireSiteCapability,
  requireWritableSite,
} from "./builder-route-gates";

let builderPlatform: BuilderPlatformForTests;
let lockedSite: BuilderSite;
let unlockedSite: BuilderSite;

const admin: SignedInMember = { email: "admin@example.org", role: "admin" };
const editor: SignedInMember = { email: "editor@example.org", role: "editor" };
const newsContributor: SignedInMember = { email: "news@example.org", role: "news-contributor" };

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  const { database } = builderPlatform;
  for (const [siteId, lockedAt] of [
    ["gates-locked", new Date()],
    ["gates-unlocked", null],
  ] as const) {
    const liveVersion = makeSiteVersionId();
    await database.batch([
      database.insert(sitesTable).values({ id: siteId, displayName: siteId, liveVersion, lockedAt }),
      ...createSiteVersionStatements(database, {
        siteId,
        versionId: liveVersion,
        kind: "template",
        createdBy: admin.email,
        files: [{ filePath: "pages/news/existing.md", contentHash: "a".repeat(32), size: 10 }],
      }),
    ]);
  }
  lockedSite = await requireBuilderSite(database, "gates-locked");
  unlockedSite = await requireBuilderSite(database, "gates-unlocked");
});

afterAll(() => builderPlatform.dispose());

/** The HTTP status a gate ended the request with, or "passed". */
async function gateOutcome(runGate: () => unknown): Promise<number | "passed"> {
  try {
    await runGate();
    return "passed";
  } catch (gateRefusal) {
    if (gateRefusal instanceof HTTPException) return gateRefusal.status;
    throw gateRefusal;
  }
}

describe("builder route gates", () => {
  it("answers 404 for a site that doesn't exist", async () => {
    expect(await gateOutcome(() => requireBuilderSite(builderPlatform.database, "no-such-site"))).toBe(404);
  });

  it("lets anyone allowed create a new news file on a locked site, and nothing else", async () => {
    const { database } = builderPlatform;
    expect(await gateOutcome(() => requireWritableSite(database, newsContributor, lockedSite, { filePath: "pages/news/new.md" }))).toBe("passed");
    expect(await gateOutcome(() => requireWritableSite(database, admin, lockedSite, { filePath: "pages/news/new.md" }))).toBe("passed");
    expect(await gateOutcome(() => requireWritableSite(database, admin, lockedSite, { filePath: "pages/news/existing.md" }))).toBe(423);
    expect(await gateOutcome(() => requireWritableSite(database, admin, lockedSite, { filePath: "pages/index.html" }))).toBe(423);
    expect(await gateOutcome(() => requireWritableSite(database, admin, lockedSite, { deleteFilePath: "pages/news/new.md" }))).toBe(423);
    expect(await gateOutcome(() => requireWritableSite(database, admin, lockedSite))).toBe(423);
  });

  it("checks the path against the role on an unlocked site", async () => {
    const { database } = builderPlatform;
    expect(await gateOutcome(() => requireWritableSite(database, newsContributor, unlockedSite, { filePath: "pages/news/existing.md" }))).toBe("passed");
    expect(await gateOutcome(() => requireWritableSite(database, newsContributor, unlockedSite, { filePath: "pages/index.html" }))).toBe(403);
    expect(await gateOutcome(() => requireWritableSite(database, newsContributor, unlockedSite, { deleteFilePath: "pages/news/existing.md" }))).toBe(403);
    expect(await gateOutcome(() => requireWritableSite(database, editor, unlockedSite, { filePath: "_general/viewer.js" }))).toBe(403);
    expect(await gateOutcome(() => requireWritableSite(database, editor, unlockedSite, { deleteFilePath: "pages/news/existing.md" }))).toBe("passed");
  });

  it("checks a capability on the site, which the lock can refuse", async () => {
    expect(await gateOutcome(() => requireSiteCapability(editor, lockedSite, "site.lock"))).toBe("passed");
    expect(await gateOutcome(() => requireSiteCapability(editor, lockedSite, "version.publish"))).toBe(403);
    expect(await gateOutcome(() => requireSiteCapability(editor, unlockedSite, "version.publish"))).toBe("passed");
  });

  it("checks capabilities that aren't about one site, and keeps Master Files to admins", async () => {
    expect(await gateOutcome(() => requireMemberCapability(admin, "site.manage"))).toBe("passed");
    expect(await gateOutcome(() => requireMemberCapability(editor, "members.manage"))).toBe(403);
    expect(await gateOutcome(() => requireAdminMember(admin))).toBe("passed");
    expect(await gateOutcome(() => requireAdminMember(editor))).toBe(403);
  });
});
