import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { publishedSiteFileContentType } from "../../site-publisher/published-site-file-content-types";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireBuilderSite, requireSiteCapability, requireWritableSite } from "../role-permissions/builder-route-gates";
import { contentHashHeaderSchema, storeSiteFileContent } from "../site-files/site-file-contents";
import { requireSiteFileUploadSize } from "../site-files/site-file-upload-size";
import {
  deleteSiteVersionFileStatement,
  listSiteVersionFilesInFolder,
  saveSiteVersionFileStatement,
} from "../site-files/site-version-file-records";
import { countLiveVersionWriteStatements, editableVersion, findSiteWriteTarget } from "../site-versions/site-write-target";
import { siteRouteParamsSchema } from "../sites/site-ids";
import {
  MAX_UPLOADED_SITE_IMAGE_BYTES,
  SITE_IMAGES_FOLDER,
  UPLOADED_SITE_IMAGE_CONTENT_TYPES,
  siteImagePathSchema,
  uploadedSiteImageNameSchema,
} from "./site-image-names";

/**
 * `/api/builder/sites/:siteId/images`: the images in the version being
 * edited, under its `images/` folder, as hosted LessWordPress's images routes.
 */
export const siteImageRoutes = new Hono<BuilderWorkerContext>()
  .get("/:siteId/images", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const site = await requireBuilderSite(database, c.req.valid("param").siteId);
    const imageFiles = await listSiteVersionFilesInFolder(database, editableVersion(site), SITE_IMAGES_FOLDER);
    return c.json({
      items: imageFiles.map((imageFile) => ({
        path: imageFile.filePath.slice(SITE_IMAGES_FOLDER.length + 1),
        size: imageFile.size,
        contentHash: imageFile.contentHash,
        contentType: publishedSiteFileContentType(imageFile.filePath),
      })),
    });
  })
  // Upload: the image's bytes as the body, its type as Content-Type. Allowed on a locked site, as in hosted.
  .put(
    "/:siteId/images/:imageName{.+}",
    zValidator("param", siteRouteParamsSchema.extend({ imageName: uploadedSiteImageNameSchema }), refuseInvalidBuilderRequest),
    zValidator("header", contentHashHeaderSchema, refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const { siteId, imageName } = c.req.valid("param");
      const site = await requireBuilderSite(database, siteId);
      requireSiteCapability(c.var.signedInMember, site, "images.upload");
      const imageContentType = c.req.header("content-type");
      if (imageContentType && !UPLOADED_SITE_IMAGE_CONTENT_TYPES.has(imageContentType)) {
        refuseBuilderRequest(400, { error: `Unsupported image type: ${imageContentType}` });
      }
      const imageSize = requireSiteFileUploadSize(c.req.raw, MAX_UPLOADED_SITE_IMAGE_BYTES);
      const contentHash = c.req.valid("header")["x-content-hash"];
      await storeSiteFileContent(c.env.SITE_FILES, contentHash, c.req.raw.body ?? "");

      const writeTarget = await findSiteWriteTarget(database, site, c.var.signedInMember);
      const imageFilePath = `${SITE_IMAGES_FOLDER}/${imageName}`;
      await database.batch([
        auditLogEntryStatement(database, {
          actorEmail: c.var.signedInMember.email,
          action: "image.upload",
          siteId: site.id,
          target: imageName,
          metadata: { version: writeTarget.versionIds[0], bytes: imageSize },
        }),
        ...writeTarget.versionIds.map((versionId) =>
          saveSiteVersionFileStatement(database, versionId, { filePath: imageFilePath, contentHash, size: imageSize }),
        ),
        ...countLiveVersionWriteStatements(database, site.id, writeTarget),
      ]);
      return c.json({ path: imageName, draftVersion: writeTarget.draftVersion });
    },
  )
  .delete(
    "/:siteId/images/:imagePath{.+}",
    zValidator("param", siteRouteParamsSchema.extend({ imagePath: siteImagePathSchema }), refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const { siteId, imagePath } = c.req.valid("param");
      const site = await requireBuilderSite(database, siteId);
      await requireWritableSite(database, c.var.signedInMember, site);
      requireSiteCapability(c.var.signedInMember, site, "images.delete");
      const writeTarget = await findSiteWriteTarget(database, site, c.var.signedInMember);
      await database.batch([
        auditLogEntryStatement(database, {
          actorEmail: c.var.signedInMember.email,
          action: "image.delete",
          siteId: site.id,
          target: imagePath,
          metadata: { version: writeTarget.versionIds[0] },
        }),
        ...writeTarget.versionIds.map((versionId) =>
          deleteSiteVersionFileStatement(database, versionId, `${SITE_IMAGES_FOLDER}/${imagePath}`),
        ),
        ...countLiveVersionWriteStatements(database, site.id, writeTarget),
      ]);
      return c.json({ ok: true, draftVersion: writeTarget.draftVersion });
    },
  );
