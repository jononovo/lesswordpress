import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { isValidSiteId } from "../../site-publisher/published-site-worker-name";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext, SignedInMember } from "../builder-worker-context";
import {
  requireBuilderSite,
  requireMemberCapability,
  requireSiteCapability,
  requireWritableSite,
} from "../role-permissions/builder-route-gates";
import { MAX_SITE_DOMAINS, siteHostnameSchema } from "../site-domains/site-hostnames";
import { uploadedSiteFilesSchema } from "../site-files/uploaded-site-files";
import { createSiteFromTemplate, createSiteFromUploadedFiles, type NewSite } from "./site-creation";
import { deleteSite } from "./site-deletion";
import { SITE_ID_RULE_MESSAGE, siteIdSchema, siteRouteParamsSchema } from "./site-ids";
import { setSiteLocked } from "./site-lock";
import { findBuilderSite, listBuilderSites } from "./site-records";

const newSiteSchema = z.object({
  id: siteIdSchema,
  displayName: z.string().trim().min(1).max(100),
  domains: z.array(siteHostnameSchema).max(MAX_SITE_DOMAINS).optional(),
});

const importedSiteSchema = newSiteSchema.extend({ files: uploadedSiteFilesSchema });

/** `/api/builder/sites`: the sites, as hosted LessWordPress's routes of the same names. */
export const siteRoutes = new Hono<BuilderWorkerContext>()
  // The site list; with `?check=<id>`, whether that id is free for a new site.
  .get("/", zValidator("query", z.object({ check: z.string().optional() }), refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const { check: checkedSiteId } = c.req.valid("query");
    if (checkedSiteId === undefined) return c.json({ items: await listBuilderSites(database) });
    if (!isValidSiteId(checkedSiteId)) return c.json({ available: false, reason: SITE_ID_RULE_MESSAGE });
    if (await findBuilderSite(database, checkedSiteId)) return c.json({ available: false, reason: "Already in use." });
    return c.json({ available: true });
  })
  // "Add new site → From template".
  .post("/", zValidator("json", newSiteSchema, refuseInvalidBuilderRequest), async (c) => {
    requireMemberCapability(c.var.signedInMember, "site.manage");
    const createdSite = await createSiteFromTemplate(c.env, newSiteFrom(c.req.valid("json")), c.var.signedInMember.email);
    return c.json(createdSite, 201);
  })
  // "Add new site → Import", once the browser has uploaded the files to /site-file-contents.
  .post("/import", zValidator("json", importedSiteSchema, refuseInvalidBuilderRequest), async (c) => {
    requireMemberCapability(c.var.signedInMember, "site.manage");
    const importedSite = c.req.valid("json");
    const createdSite = await createSiteFromUploadedFiles(
      drizzle(c.env.DB),
      newSiteFrom(importedSite),
      importedSite.files,
      c.var.signedInMember.email,
    );
    return c.json(createdSite, 201);
  })
  .get("/:siteId", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) =>
    c.json(await requireBuilderSite(drizzle(c.env.DB), c.req.valid("param").siteId)),
  )
  .delete("/:siteId", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    const database = drizzle(c.env.DB);
    const site = await requireBuilderSite(database, c.req.valid("param").siteId);
    await requireWritableSite(database, c.var.signedInMember, site);
    requireSiteCapability(c.var.signedInMember, site, "site.manage");
    await deleteSite(c.env, site, c.var.signedInMember.email);
    return c.body(null, 204);
  })
  // Lock and unlock check only `site.lock`, which a locked site allows, so a locked site can be unlocked.
  .post("/:siteId/lock", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    await changeSiteLock(c.env, c.var.signedInMember, c.req.valid("param").siteId, true);
    return c.json({ ok: true, locked: true });
  })
  .delete("/:siteId/lock", zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest), async (c) => {
    await changeSiteLock(c.env, c.var.signedInMember, c.req.valid("param").siteId, false);
    return c.json({ ok: true, locked: false });
  });

function newSiteFrom(requestedSite: z.output<typeof newSiteSchema>): NewSite {
  return { id: requestedSite.id, displayName: requestedSite.displayName, domains: [...new Set(requestedSite.domains ?? [])] };
}

async function changeSiteLock(builderWorkerEnv: BuilderWorkerEnv, signedInMember: SignedInMember, siteId: string, locked: boolean) {
  const database = drizzle(builderWorkerEnv.DB);
  const site = await requireBuilderSite(database, siteId);
  requireSiteCapability(signedInMember, site, "site.lock");
  await setSiteLocked(database, site, locked, signedInMember.email);
}
