import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext } from "../builder-worker-context";
import { requireBuilderSite, requireSiteCapability, requireWritableSite } from "../role-permissions/builder-route-gates";
import { siteRouteParamsSchema } from "../sites/site-ids";
import { connectSiteDomain, removeSiteDomain } from "./site-domain-changes";
import { siteHostnameSchema } from "./site-hostnames";

/** `/api/builder/sites/:siteId/domains`: the hostnames a site is served at. Needs `site.manage`; a locked site refuses. */
export const siteDomainRoutes = new Hono<BuilderWorkerContext>()
  .post(
    "/:siteId/domains",
    zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("json", z.object({ hostname: siteHostnameSchema }), refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const site = await requireBuilderSite(database, c.req.valid("param").siteId);
      await requireWritableSite(database, c.var.signedInMember, site);
      requireSiteCapability(c.var.signedInMember, site, "site.manage");
      const domain = await connectSiteDomain(c.env, site, c.req.valid("json").hostname, c.var.signedInMember.email);
      return c.json({ ok: true, domain });
    },
  )
  .delete(
    "/:siteId/domains/:hostname",
    zValidator("param", siteRouteParamsSchema.extend({ hostname: siteHostnameSchema }), refuseInvalidBuilderRequest),
    async (c) => {
      const database = drizzle(c.env.DB);
      const { siteId, hostname } = c.req.valid("param");
      const site = await requireBuilderSite(database, siteId);
      await requireWritableSite(database, c.var.signedInMember, site);
      requireSiteCapability(c.var.signedInMember, site, "site.manage");
      await removeSiteDomain(c.env, site, hostname, c.var.signedInMember.email);
      return c.body(null, 204);
    },
  );
