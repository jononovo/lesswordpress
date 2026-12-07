import { z } from "zod";
import { isValidSiteId } from "../../site-publisher/published-site-worker-name";

/** The site id rule as hosted LessWordPress words it for people. */
export const SITE_ID_RULE_MESSAGE = "Use lowercase letters and numbers, with single hyphens between words, up to 30 characters.";

/** A site id: a DNS name, since it names the site's published Worker. */
export const siteIdSchema = z.string().refine(isValidSiteId, SITE_ID_RULE_MESSAGE);

/** The `:siteId` of every route under `/api/builder/sites/:siteId`. */
export const siteRouteParamsSchema = z.object({ siteId: siteIdSchema });
