import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sitesTable } from "../../database/sites-table";
import { startBuilderPlatformForTests } from "../builder-platform-for-tests";
import {
  deleteSiteVersionFileStatement,
  findSiteVersionFile,
  listSiteVersionFiles,
  listSiteVersionFilesInFolder,
  moveSiteVersionFileStatement,
  saveSiteVersionFileStatement,
} from "../site-files/site-version-file-records";
import {
  copySiteVersionStatements,
  createSiteVersionStatements,
  deleteSiteVersionStatement,
  listSiteVersions,
  makeSiteVersionId,
} from "./site-version-records";

let builderPlatform: Awaited<ReturnType<typeof startBuilderPlatformForTests>>;
let database: DrizzleD1Database;

beforeAll(async () => {
  builderPlatform = await startBuilderPlatformForTests();
  database = drizzle(builderPlatform.builderWorkerEnv.DB);
});

afterAll(() => builderPlatform.dispose());

const homePage = { filePath: "pages/index.html", contentHash: "a".repeat(32), size: 120 };
const styles = { filePath: "styles.css", contentHash: "b".repeat(32), size: 40 };

async function createSiteWithVersion(siteId: string) {
  const versionId = makeSiteVersionId();
  await database.batch([
    database.insert(sitesTable).values({ id: siteId, displayName: siteId, liveVersion: versionId }),
    ...createSiteVersionStatements(database, {
      siteId,
      versionId,
      kind: "template",
      createdBy: "admin@example.org",
      files: [homePage, styles],
    }),
  ]);
  return versionId;
}

describe("site versions in D1", () => {
  it("creates a version from a list of files and copies it with one statement", async () => {
    const templateVersionId = await createSiteWithVersion("versions-copy");
    const backupVersionId = makeSiteVersionId();

    await database.batch(
      copySiteVersionStatements(database, {
        siteId: "versions-copy",
        fromVersionId: templateVersionId,
        toVersionId: backupVersionId,
        kind: "backup",
        createdBy: "editor@example.org",
      }),
    );

    expect(await listSiteVersionFiles(database, backupVersionId)).toEqual([homePage, styles]);
    const siteVersions = await listSiteVersions(database, "versions-copy");
    expect(siteVersions.map((siteVersion) => [siteVersion.id, siteVersion.kind, siteVersion.createdBy]).sort()).toEqual(
      [
        [templateVersionId, "template", "admin@example.org"],
        [backupVersionId, "backup", "editor@example.org"],
      ].sort(),
    );
  });

  it("saves, moves and deletes a file in one version without touching the others", async () => {
    const templateVersionId = await createSiteWithVersion("versions-files");
    const draftVersionId = makeSiteVersionId();
    const changedHomePage = { ...homePage, contentHash: "c".repeat(32), size: 99 };

    await database.batch([
      ...copySiteVersionStatements(database, {
        siteId: "versions-files",
        fromVersionId: templateVersionId,
        toVersionId: draftVersionId,
        kind: "draft",
        createdBy: "editor@example.org",
      }),
      saveSiteVersionFileStatement(database, draftVersionId, changedHomePage),
      moveSiteVersionFileStatement(database, draftVersionId, "styles.css", "assets/styles.css"),
    ]);

    expect(await listSiteVersionFiles(database, draftVersionId)).toEqual([
      { ...styles, filePath: "assets/styles.css" },
      changedHomePage,
    ]);
    expect(await listSiteVersionFiles(database, templateVersionId)).toEqual([homePage, styles]);

    await database.batch([deleteSiteVersionFileStatement(database, draftVersionId, "pages/index.html")]);
    expect(await findSiteVersionFile(database, draftVersionId, "pages/index.html")).toBeUndefined();
  });

  it("lists a folder's files at any depth, minding case", async () => {
    const templateVersionId = await createSiteWithVersion("versions-folder");
    const logo = { filePath: "images/logo.png", contentHash: "d".repeat(32), size: 4 };
    const cover = { filePath: "images/news/cover.png", contentHash: "e".repeat(32), size: 4 };
    await database.batch([
      saveSiteVersionFileStatement(database, templateVersionId, logo),
      saveSiteVersionFileStatement(database, templateVersionId, cover),
      saveSiteVersionFileStatement(database, templateVersionId, { ...logo, filePath: "Images/other.png" }),
    ]);
    expect(await listSiteVersionFilesInFolder(database, templateVersionId, "images")).toEqual([logo, cover]);
  });

  it("deletes a version's file list with the version", async () => {
    const templateVersionId = await createSiteWithVersion("versions-delete");
    await database.batch([deleteSiteVersionStatement(database, templateVersionId)]);
    expect(await listSiteVersionFiles(database, templateVersionId)).toEqual([]);
  });

  it("makes version ids that sort by creation time", () => {
    expect(makeSiteVersionId()).toMatch(/^version-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f]{6}$/);
  });
});
