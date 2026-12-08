import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { CloudflareApiError } from "../site-publisher/cloudflare-api-request";
import { SiteHostnameZoneNotFoundError } from "../site-publisher/published-site-domain-attachment";
import type { BuilderWorkerContext } from "./builder-worker-context";
import { masterFileRoutes } from "./master-files/master-file-routes";
import { signInMember } from "./member-sign-in/member-sign-in";
import { signedInMemberRoutes } from "./member-sign-in/signed-in-member-routes";
import { memberRoutes } from "./members/member-routes";
import { publishedSiteRoutes } from "./published-sites/published-site-routes";
import { siteDomainRoutes } from "./site-domains/site-domain-routes";
import { siteFileContentRoutes } from "./site-files/site-file-content-routes";
import { siteFileRoutes } from "./site-files/site-file-routes";
import { siteImageRoutes } from "./site-images/site-image-routes";
import { siteNewsRoutes } from "./site-news/site-news-routes";
import { siteDraftRoutes } from "./site-versions/site-draft-routes";
import { siteVersionRoutes } from "./site-versions/site-version-routes";
import { siteRoutes } from "./sites/site-routes";
import { stitchModelRoutes } from "./stitch/stitch-model-routes";
import { submissionRoutes } from "./submissions/submission-routes";

const builderApi = new Hono<BuilderWorkerContext>()
  .basePath("/api")
  .onError((routeError, c) => {
    if (routeError instanceof HTTPException) return routeError.getResponse();
    if (routeError instanceof SiteHostnameZoneNotFoundError) return c.json({ error: routeError.message }, 400);
    if (routeError instanceof CloudflareApiError) return c.json({ error: routeError.message }, 502);
    console.error(routeError);
    return c.json({ error: "Something went wrong." }, 500);
  })
  .get("/health", (c) => c.json({ ok: true }))
  // Access signs members in with a cookie, so a change a browser sends from another site is refused, as hosted refuses it.
  .use("/builder/*", csrf())
  .use("/builder/*", signInMember)
  .route("/builder", signedInMemberRoutes)
  .route("/builder/sites", siteRoutes)
  .route("/builder/sites", siteDomainRoutes)
  .route("/builder/sites", siteFileRoutes)
  .route("/builder/sites", siteImageRoutes)
  .route("/builder/sites", siteNewsRoutes)
  .route("/builder/sites", siteVersionRoutes)
  .route("/builder/sites", siteDraftRoutes)
  .route("/builder/site-file-contents", siteFileContentRoutes)
  .route("/builder/members", memberRoutes)
  .route("/builder/submissions", submissionRoutes)
  .route("/builder/master-files", masterFileRoutes)
  .route("/builder/stitch", stitchModelRoutes)
  .route("/builder", publishedSiteRoutes);

export type BuilderApi = typeof builderApi;

export default builderApi;
