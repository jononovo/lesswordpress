import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireMemberCapability } from "../role-permissions/builder-route-gates";
import { readSiteFileContent, siteFileContentHashSchema, storeSiteFileContent } from "./site-file-contents";
import { requireSiteFileUploadSize } from "./site-file-upload-size";
import { MAX_UPLOADED_SITE_FILE_BYTES } from "./uploaded-site-files";

const siteFileContentParamsSchema = z.object({ contentHash: siteFileContentHashSchema });

/**
 * `/api/builder/site-file-contents/:contentHash`: site file contents by
 * their content hash.
 *
 * - `GET`: the bytes, for any member, since an install is one
 *   organization and every member reads every site. The builder app's
 *   editor and preview read files through it and take each file's type
 *   from its path. A content never changes under its hash, so the browser
 *   keeps it.
 * - `PUT`: one file of a site being imported or uploaded, as its raw
 *   bytes. The browser then lists the files to make the site or the
 *   version (`POST /sites/import`, `POST /sites/:siteId/upload`). Needs
 *   `site.manage`.
 */
export const siteFileContentRoutes = new Hono<BuilderWorkerContext>()
  .get("/:contentHash", zValidator("param", siteFileContentParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const fileContent = await readSiteFileContent(c.env.SITE_FILES, c.req.valid("param").contentHash);
    if (!fileContent) refuseBuilderRequest(404, { error: "Not found" });
    return c.body(fileContent.body, 200, {
      "Content-Type": "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
      // A site's HTML or SVG opened from here never runs its scripts with the builder's sign-in.
      "Content-Security-Policy": "sandbox",
      "X-Content-Type-Options": "nosniff",
    });
  })
  .put("/:contentHash", zValidator("param", siteFileContentParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    requireMemberCapability(c.var.signedInMember, "site.manage");
    requireSiteFileUploadSize(c.req.raw, MAX_UPLOADED_SITE_FILE_BYTES);
    await storeSiteFileContent(c.env.SITE_FILES, c.req.valid("param").contentHash, c.req.raw.body ?? "");
    return c.json({ ok: true });
  });
