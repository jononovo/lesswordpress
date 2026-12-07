import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireBuilderSite, requireSiteCapability } from "../role-permissions/builder-route-gates";
import { siteRouteParamsSchema } from "../sites/site-ids";
import { discardSiteDraft, publishSiteDraft } from "./site-draft-changes";

/**
 * `/api/builder/sites/:siteId/publish` and `/draft`: make the draft live,
 * or throw it away, as hosted LessWordPress's routes. Both need
 * `version.publish`, which a locked site refuses.
 */
export const siteDraftRoutes = new Hono<BuilderWorkerContext>()
  .post("/:siteId/publish", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const site = await requireBuilderSite(database, c.req.valid("param").siteId);
    requireSiteCapability(c.var.signedInMember, site, "version.publish");
    return c.json({ ok: true, liveVersion: await publishSiteDraft(database, site, c.var.signedInMember) });
  })
  .delete("/:siteId/draft", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const site = await requireBuilderSite(database, c.req.valid("param").siteId);
    requireSiteCapability(c.var.signedInMember, site, "version.publish");
    await discardSiteDraft(database, site, c.var.signedInMember);
    return c.body(null, 204);
  });
