import { zValidator } from "@hono/zod-validator";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import { z } from "zod";
import { publishUploadedSiteVersion } from "../../site-publisher/publish-static-site";
import { openPublishedSiteAssetsUploadSession, uploadPublishedSiteAssetsBucket } from "../../site-publisher/published-site-assets-upload";
import { PUBLISHED_SITE_WORKER_MODULE_CODE } from "../../site-publisher/published-site-worker-module-code";
import { publishedSiteWorkerNameForSite } from "../../site-publisher/published-site-worker-name";
import { publishedSiteWorkerExists } from "../../site-publisher/published-site-worker-script";
import { auditLogEntryStatement } from "../audit-log/audit-log-entries";
import { refuseBuilderRequest } from "../builder-route-refusal";
import { refuseInvalidBuilderRequest } from "../builder-request-validation";
import type { BuilderWorkerContext, SignedInMember } from "../builder-worker-context";
import { findCloudflareAccountCredentials } from "../cloudflare-account-credentials";
import { requireBuilderSite, requireMemberCapability, requireSiteVersion } from "../role-permissions/builder-route-gates";
import { recordLiveVersionOnlineStatement } from "../site-versions/live-version-changes";
import { SITE_VERSION_ID_RULE } from "../site-versions/site-version-records";
import { siteRouteParamsSchema } from "../sites/site-ids";
import { publishedSiteInstallSettings } from "./published-site-install-settings";
import { findWorkersDevSubdomain } from "./workers-dev-subdomain";

/** Cloudflare's static asset limits: 20,000 files a version, 25 MiB a file. */
const MAX_PUBLISHED_SITE_FILES = 20_000;
const MAX_PUBLISHED_SITE_FILE_BYTES = 25 * 1024 * 1024;

const publishedSiteAssetsManifestSchema = z
  .record(
    z.string().startsWith("/").max(1024),
    z.object({ hash: z.string().regex(/^[0-9a-f]{32}$/), size: z.number().int().min(0).max(MAX_PUBLISHED_SITE_FILE_BYTES) }),
  )
  .refine((manifest) => Object.keys(manifest).length <= MAX_PUBLISHED_SITE_FILES, `A site holds at most ${MAX_PUBLISHED_SITE_FILES} files`);

const uploadedSiteVersionSchema = z.object({
  /** The builder version the browser built, which a live upload must be the live version. */
  siteVersion: z.string().regex(SITE_VERSION_ID_RULE),
  assetsCompletionToken: z.string().min(1).max(8192),
  /** The built site's `_redirects`, which Cloudflare takes as a setting, not a file. */
  redirectsFileContent: z.string().max(1024 * 1024).optional(),
});

const publishedSiteVersionSchema = z.discriminatedUnion("makeLive", [
  uploadedSiteVersionSchema.extend({
    makeLive: z.literal(true),
    /** The site's `liveVersionChangeCount` the browser read before listing the files it built, recorded as online after the deploy. */
    liveVersionChangeCount: z.number().int().min(0),
  }),
  uploadedSiteVersionSchema.extend({ makeLive: z.literal(false) }),
]);

/**
 * Publish, in three steps the builder app takes after building a version
 * of the site in the browser:
 *
 * 1. `assets-upload-session`: the built site's manifest (path → hash, size);
 *    Cloudflare answers which files it still needs, in buckets;
 * 2. `assets-upload`: each bucket as a multipart form, passed on to
 *    Cloudflare unread with the upload token;
 * 3. `versions`: the site's Worker version with the published-site
 *    script, its bindings and the redirects, made live (the live version
 *    only, recorded as online at the change count it was built from) or
 *    left behind its preview link (Share preview).
 *
 * All three need `version.publish`. A locked site may still be published:
 * its live version keeps taking new articles and images, which have to go
 * online.
 */
export const publishedSiteRoutes = new Hono<BuilderWorkerContext>()
  // The install's Turnstile site key, which the builder app builds forms with, and the account's workers.dev
  // subdomain, which the app makes sites' free addresses from (null without Cloudflare settings, as in local development).
  .get("/published-site-settings", async (c) => {
    const credentials = findCloudflareAccountCredentials(c.env);
    return c.json({
      turnstileSiteKey: c.env.TURNSTILE_SITE_KEY || null,
      workersDevSubdomain: credentials ? await findWorkersDevSubdomain(credentials) : null,
    });
  })
  .post(
    "/sites/:siteId/published-site/assets-upload-session",
    zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("json", z.object({ manifest: publishedSiteAssetsManifestSchema }), refuseInvalidBuilderRequest),
    async (c) => {
      const { site, credentials } = await requireSitePublishing(c.env, c.var.signedInMember, c.req.valid("param").siteId);
      return c.json(await openPublishedSiteAssetsUploadSession(credentials, publishedSiteWorkerNameForSite(site.id), c.req.valid("json").manifest));
    },
  )
  .post(
    "/sites/:siteId/published-site/assets-upload",
    zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("header", z.object({ "x-assets-upload-token": z.string().min(1).max(8192) }), refuseInvalidBuilderRequest),
    async (c) => {
      const { credentials } = await requireSitePublishing(c.env, c.var.signedInMember, c.req.valid("param").siteId);
      const contentType = c.req.header("content-type") ?? "";
      if (!contentType.startsWith("multipart/form-data")) {
        refuseBuilderRequest(400, { error: "Send each bucket as multipart/form-data, as Cloudflare takes it." });
      }
      const completionToken = await uploadPublishedSiteAssetsBucket(credentials, c.req.valid("header")["x-assets-upload-token"], {
        relayedBody: { body: c.req.raw.body, contentType },
      });
      return c.json({ completionToken: completionToken ?? null });
    },
  )
  .post(
    "/sites/:siteId/published-site/versions",
    zValidator("param", siteRouteParamsSchema, refuseInvalidBuilderRequest),
    zValidator("json", publishedSiteVersionSchema, refuseInvalidBuilderRequest),
    async (c) => {
      const { database, site, credentials } = await requireSitePublishing(c.env, c.var.signedInMember, c.req.valid("param").siteId);
      const uploadedSiteVersion = c.req.valid("json");
      const { siteVersion, assetsCompletionToken, redirectsFileContent, makeLive } = uploadedSiteVersion;
      await requireSiteVersion(database, site, siteVersion);
      if (uploadedSiteVersion.makeLive) {
        if (siteVersion !== site.liveVersion) {
          refuseBuilderRequest(409, { error: "Only the live version goes online. Publish the draft or restore the version first." });
        }
        if (uploadedSiteVersion.liveVersionChangeCount > site.liveVersionChangeCount) {
          refuseBuilderRequest(409, { error: `The live version has had ${site.liveVersionChangeCount} changes, not ${uploadedSiteVersion.liveVersionChangeCount}.` });
        }
      }
      const installSettings = await publishedSiteInstallSettings(c.env, site.id);
      if (!makeLive && !(await publishedSiteWorkerExists(credentials, publishedSiteWorkerNameForSite(site.id)))) {
        refuseBuilderRequest(409, { error: "Publish the site once before sharing a preview: a site's first upload goes live." });
      }

      const publication = await publishUploadedSiteVersion(credentials, {
        siteId: site.id,
        siteDisplayName: site.displayName,
        installSettings,
        publishedSiteWorkerModuleCode: PUBLISHED_SITE_WORKER_MODULE_CODE,
        makeLive,
        assetsCompletionToken,
        redirectsFileContent,
        siteHostnames: site.domains,
      });
      const previewLink = publication.previewLink ?? null;
      await database.batch([
        auditLogEntryStatement(database, {
          actorEmail: c.var.signedInMember.email,
          action: makeLive ? "published-site.deploy" : "published-site.preview",
          siteId: site.id,
          target: siteVersion,
          metadata: { cloudflareVersionId: publication.versionId, previewLink, isLive: publication.isLive },
        }),
        ...(uploadedSiteVersion.makeLive ? [recordLiveVersionOnlineStatement(database, site.id, uploadedSiteVersion.liveVersionChangeCount)] : []),
      ]);
      return c.json({ ...publication, previewLink });
    },
  );

/** The site, for someone who may publish it, with the Cloudflare account it publishes to. */
async function requireSitePublishing(builderWorkerEnv: BuilderWorkerEnv, signedInMember: SignedInMember, siteId: string) {
  const database = drizzle(builderWorkerEnv.DB);
  const site = await requireBuilderSite(database, siteId);
  requireMemberCapability(signedInMember, "version.publish");
  const credentials = findCloudflareAccountCredentials(builderWorkerEnv);
  if (!credentials) refuseBuilderRequest(503, { error: "Publishing needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN." });
  return { database, site, credentials };
}
