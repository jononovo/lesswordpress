import { z } from "zod";
import { isValidSiteId, SITE_ID_RULE_MESSAGE } from "../../site-publisher/published-site-worker-name";

/** A site id: a DNS name, since it names the site's published Worker. */
export const siteIdSchema = z.string().refine(isValidSiteId, SITE_ID_RULE_MESSAGE);

/** The `:siteId` of every route under `/api/builder/sites/:siteId`. */
export const siteRouteParamsSchema = z.object({ siteId: siteIdSchema });
