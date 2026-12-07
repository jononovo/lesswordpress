import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireMemberCapability } from "../role-permissions/builder-route-gates";
import { siteFileContentHashSchema, storeSiteFileContent } from "./site-file-contents";
import { requireSiteFileUploadSize } from "./site-file-upload-size";
import { MAX_UPLOADED_SITE_FILE_BYTES } from "./uploaded-site-files";

/**
 * `PUT /api/builder/site-file-contents/:contentHash`: one file of a site
 * being imported or uploaded, as its raw bytes, stored under its content
 * hash. The browser then lists the files to make the site or the version
 * (`POST /sites/import`, `POST /sites/:siteId/upload`). Needs `site.manage`.
 */
export const siteFileContentRoutes = new Hono<BuilderWorkerContext>().put(
  "/:contentHash",
  zValidator("param", z.object({ contentHash: siteFileContentHashSchema }), refuseInvalidBuilderRequest),
  async (c) => {
    requireMemberCapability(c.var.signedInMember, "site.manage");
    requireSiteFileUploadSize(c.req.raw, MAX_UPLOADED_SITE_FILE_BYTES);
    await storeSiteFileContent(c.env.SITE_FILES, c.req.valid("param").contentHash, c.req.raw.body ?? "");
    return c.json({ ok: true });
  },
);
