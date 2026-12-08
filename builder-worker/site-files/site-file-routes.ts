import { zValidator } from "@hono/zod-validator";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { publishedSiteFileContentType, publishedSiteFileExtension } from "../../site-publisher/published-site-file-content-types";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireBuilderSite, requireSiteVersion, requireWritableSite } from "../role-permissions/builder-route-gates";
import { SITE_VERSION_ID_RULE } from "../site-versions/site-version-records";
import { countLiveVersionWriteStatements, editableVersion, findSiteWriteTarget } from "../site-versions/site-write-target";
import { siteRouteParamsSchema } from "../sites/site-ids";
import type { BuilderSite } from "../sites/site-records";
import { contentHashHeaderSchema, readSiteFileContent, SITE_FILE_SANDBOX_HEADERS, storeSiteFileContent } from "./site-file-contents";
import { siteFilePathSchema } from "./site-file-paths";
import { maxSiteFileBytes } from "./site-file-size-limits";
import { requireSiteFileUploadSize } from "./site-file-upload-size";
import {
  deleteSiteVersionFileStatement,
  findSiteVersionFile,
  listSiteVersionFiles,
  moveSiteVersionFileStatement,
  saveSiteVersionFileStatement,
} from "./site-version-file-records";

const siteFileRouteParamsSchema = siteRouteParamsSchema.extend({ filePath: siteFilePathSchema });

/** `?version=`: read another version than the one being edited, e.g. to build an older one or download the live one. */
const siteVersionQuerySchema = z.object({ version: z.string().regex(SITE_VERSION_ID_RULE).optional() });

/**
 * `/api/builder/sites/:siteId/files`: the files of the version being
 * edited, as hosted LessWordPress's files routes. Writes go where
 * `findSiteWriteTarget` says: the draft, or the live version.
 */
export const siteFileRoutes = new Hono<BuilderWorkerContext>()
  .get(
    "/:siteId/files",
    zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("query", siteVersionQuerySchema, refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const site = await requireBuilderSite(database, c.req.valid("param").siteId);
      const siteFiles = await listSiteVersionFiles(database, await readVersionId(database, site, c.req.valid("query").version));
      return c.json({
        items: siteFiles.map((siteFile) => ({
          path: siteFile.filePath,
          size: siteFile.size,
          contentHash: siteFile.contentHash,
          ext: publishedSiteFileExtension(siteFile.filePath),
        })),
      });
    },
  )
  .get(
    "/:siteId/files/:filePath{.+}",
    zValidator("param", siteFileRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("query", siteVersionQuerySchema, refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const { siteId, filePath } = c.req.valid("param");
      const site = await requireBuilderSite(database, siteId);
      const siteFile = await findSiteVersionFile(database, await readVersionId(database, site, c.req.valid("query").version), filePath);
      const fileContent = siteFile && (await readSiteFileContent(c.env.SITE_FILES, siteFile.contentHash));
      if (!fileContent) refuseBuilderRequest(404, { error: "Not found" });
      return c.body(fileContent.body, 200, { "Content-Type": publishedSiteFileContentType(filePath), ...SITE_FILE_SANDBOX_HEADERS });
    },
  )
  // Save: the file's bytes as the body, up to 2 MB for text and 15 MB for anything else.
  .put(
    "/:siteId/files/:filePath{.+}",
    zValidator("param", siteFileRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("header", contentHashHeaderSchema, refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const { siteId, filePath } = c.req.valid("param");
      const site = await requireBuilderSite(database, siteId);
      await requireWritableSite(database, c.var.signedInMember, site, { filePath });
      const fileSize = requireSiteFileUploadSize(c.req.raw, maxSiteFileBytes(filePath));
      const contentHash = c.req.valid("header")["x-content-hash"];
      await storeSiteFileContent(c.env.SITE_FILES, contentHash, c.req.raw.body ?? "");

      const writeTarget = await findSiteWriteTarget(database, site, c.var.signedInMember);
      await database.batch([
        auditLogEntryStatement(database, {
          actorEmail: c.var.signedInMember.email,
          action: "file.save",
          siteId: site.id,
          target: filePath,
          metadata: { version: writeTarget.versionIds[0], bytes: fileSize },
        }),
        ...writeTarget.versionIds.map((versionId) =>
          saveSiteVersionFileStatement(database, versionId, { filePath, contentHash, size: fileSize }),
        ),
        ...countLiveVersionWriteStatements(database, site.id, writeTarget),
      ]);
      return c.json({ ok: true, draftVersion: writeTarget.draftVersion });
    },
  )
  // Move or rename: the file keeps its content, so this is one row per version.
  .patch(
    "/:siteId/files/:filePath{.+}",
    zValidator("param", siteFileRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("json", z.object({ newPath: siteFilePathSchema }), refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const { siteId, filePath } = c.req.valid("param");
      const { newPath } = c.req.valid("json");
      const site = await requireBuilderSite(database, siteId);
      await requireWritableSite(database, c.var.signedInMember, site, { filePath: newPath, deleteFilePath: filePath });
      if (publishedSiteFileExtension(newPath) !== publishedSiteFileExtension(filePath)) {
        refuseBuilderRequest(400, {
          error: "A move keeps the file's extension. To change it, save the file at the new path, then delete the old one.",
        });
      }
      const editedVersionId = editableVersion(site);
      if (!(await findSiteVersionFile(database, editedVersionId, filePath))) refuseBuilderRequest(404, { error: "Not found" });
      if (newPath === filePath) return c.json({ ok: true, draftVersion: site.draftVersion });
      if (await findSiteVersionFile(database, editedVersionId, newPath)) {
        refuseBuilderRequest(409, { error: `A file already exists at ${newPath}.` });
      }

      const writeTarget = await findSiteWriteTarget(database, site, c.var.signedInMember);
      await database.batch([
        auditLogEntryStatement(database, {
          actorEmail: c.var.signedInMember.email,
          action: "file.move",
          siteId: site.id,
          target: newPath,
          metadata: { version: writeTarget.versionIds[0], movedFrom: filePath },
        }),
        ...writeTarget.versionIds.map((versionId) => moveSiteVersionFileStatement(database, versionId, filePath, newPath)),
        ...countLiveVersionWriteStatements(database, site.id, writeTarget),
      ]);
      return c.json({ ok: true, draftVersion: writeTarget.draftVersion });
    },
  )
  .delete("/:siteId/files/:filePath{.+}", zValidator("param", siteFileRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const { siteId, filePath } = c.req.valid("param");
    const site = await requireBuilderSite(database, siteId);
    await requireWritableSite(database, c.var.signedInMember, site, { deleteFilePath: filePath });
    const writeTarget = await findSiteWriteTarget(database, site, c.var.signedInMember);
    await database.batch([
      auditLogEntryStatement(database, {
        actorEmail: c.var.signedInMember.email,
        action: "file.save",
        siteId: site.id,
        target: filePath,
        metadata: { version: writeTarget.versionIds[0], deleted: true },
      }),
      ...writeTarget.versionIds.map((versionId) => deleteSiteVersionFileStatement(database, versionId, filePath)),
      ...countLiveVersionWriteStatements(database, site.id, writeTarget),
    ]);
    return c.json({ ok: true, draftVersion: writeTarget.draftVersion });
  });

/** The version a read asks for, or the one being edited. */
async function readVersionId(database: DrizzleD1Database, site: BuilderSite, requestedVersionId: string | undefined): Promise<string> {
  return requestedVersionId === undefined ? editableVersion(site) : requireSiteVersion(database, site, requestedVersionId);
}
