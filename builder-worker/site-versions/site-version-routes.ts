import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireBuilderSite, requireSiteCapability, requireSiteVersion, requireWritableSite } from "../role-permissions/builder-route-gates";
import { uploadedSiteFilesSchema } from "../site-files/uploaded-site-files";
import { siteRouteParamsSchema } from "../sites/site-ids";
import { backupLiveVersion, createUploadedSiteVersion, restoreSiteVersion } from "./site-version-changes";
import { SITE_VERSION_ID_RULE, listSiteVersions } from "./site-version-records";

/**
 * `/api/builder/sites/:siteId/versions` and `/upload`: a site's versions,
 * as hosted LessWordPress's routes. Each changes only database rows; Publish
 * (`published-site-routes.ts`) puts the live version online.
 */
export const siteVersionRoutes = new Hono<BuilderWorkerContext>()
  .get("/:siteId/versions", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const site = await requireBuilderSite(database, c.req.valid("param").siteId);
    const siteVersions = await listSiteVersions(database, site.id);
    return c.json({
      versions: siteVersions.map(({ id, kind, createdAt, createdBy }) => ({ id, kind, createdAt, createdBy })),
      liveVersion: site.liveVersion,
      draftVersion: site.draftVersion,
    });
  })
  // Save backup.
  .post(
    "/:siteId/versions",
    zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("json", z.object({ action: z.literal("backup") }), refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const site = await requireBuilderSite(database, c.req.valid("param").siteId);
      await requireWritableSite(database, c.var.signedInMember, site);
      requireSiteCapability(c.var.signedInMember, site, "version.bump");
      return c.json({ version: await backupLiveVersion(database, site, c.var.signedInMember) });
    },
  )
  .post(
    "/:siteId/versions/:versionId/restore",
    zValidator("param", siteRouteParamsSchema.extend({ versionId: z.string().regex(SITE_VERSION_ID_RULE) }), refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const { siteId, versionId } = c.req.valid("param");
      const site = await requireBuilderSite(database, siteId);
      await requireWritableSite(database, c.var.signedInMember, site);
      requireSiteCapability(c.var.signedInMember, site, "version.restore");
      await requireSiteVersion(database, site, versionId);
      return c.json({ ok: true, liveVersion: await restoreSiteVersion(database, site, versionId, c.var.signedInMember) });
    },
  )
  // A site zip, unzipped in the browser and uploaded to /site-file-contents, becomes the live version.
  .post(
    "/:siteId/upload",
    zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("json", z.object({ files: uploadedSiteFilesSchema }), refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const site = await requireBuilderSite(database, c.req.valid("param").siteId);
      await requireWritableSite(database, c.var.signedInMember, site);
      requireSiteCapability(c.var.signedInMember, site, "site.manage");
      const { files } = c.req.valid("json");
      const uploadedVersionId = await createUploadedSiteVersion(database, site, files, c.var.signedInMember);
      return c.json({ version: uploadedVersionId, files: files.length });
    },
  );
